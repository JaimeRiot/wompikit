---

title: Integration Lab SV (experimental)
description: Local stateful Wompi El Salvador emulator for deterministic tests without real credentials.
---

:::caution[Experimental and simulation only]
Integration Lab SV is a **private experimental** module inside the WompiKit monorepo; it is not published to npm yet. It never contacts Wompi, never moves real money, rejects real credentials and never proxies to production. It is inspired by the local developer experience of LocalStack, but it is not an extension or product of LocalStack, and it is not affiliated with Wompi either.
:::

Integration Lab SV runs a local Wompi El Salvador test environment: two stateful HTTP servers (REST and OAuth), deterministic IDs and timestamps, signed test webhooks and controllable failure scenarios. It helps run hard-to-reproduce flows in CI without a merchant account and without internet access.

## Quick start

From a clone of the monorepo:

```bash
pnpm install
pnpm --filter @wompikit/integration-lab build

# REST on 127.0.0.1:4010 and OAuth on 127.0.0.1:4011
node packages/integration-lab/dist/cli.js start
```

The CLI prints the URLs, demo credentials (`demo_client_id` / `demo_secret`), the fake webhook secret and a ready-to-paste `WompiClient` snippet.

With Docker Compose:

```bash
cd packages/integration-lab
docker compose up --build
```

Ports are published on `127.0.0.1` only. The container sets a demo admin token (`LAB_ADMIN_TOKEN`); send it in the `x-lab-admin-token` header for `/_lab/*` routes other than `/_lab/health` and the simulated checkout.

## Point the SDK to the lab

The client already supports configuring both endpoints; no SDK change is required:

```ts
import { WompiClient } from "@wompikit/core";

const client = new WompiClient({
  clientId: "demo_client_id",
  clientSecret: "demo_secret",
  region: "sv",
  apiBaseUrl: "http://127.0.0.1:4010",
  authBaseUrl: "http://127.0.0.1:4011",
});
```

Any credential pair other than the demo pair receives `401 invalid_client`; the message states that real credentials are rejected and never forwarded.

## Flow: link → simulated payment → webhook → query

```ts
const link = await client.paymentLinks.create({
  nombreProducto: "Sample product",
  monto: 2.5,
  identificadorEnlaceComercio: "ORD-LAB-0001",
});

// The local checkout is labelled «SIMULACIÓN — NO ES UN PAGO REAL».
const linkDetails = await client.paymentLinks.get(String(link.idEnlace));
console.log(linkDetails.urlEnlace);
```

The simulated payment is approved or declined through `POST /_lab/checkout/{id}/pay` (HTML form or JSON with `result: "approved" | "declined"`). Approved transactions with a configured destination send a webhook signed with `wompi_hash` (HMAC-SHA256 over the raw body). Receivers can verify it with `verifyLabWebhook` or `verifyWebhookSignature` from `@wompikit/webhooks`.

Amounts are stored internally in cents and serialized in USD: `$2.50` is represented as `2.5`, never as `250`.

## Emulated endpoints and fidelity

Every endpoint declares its fidelity level in `LAB_ENDPOINTS` (contract version `1.0.0`, verified on 2026-12-22):

| Method | Path                      | Fidelity      | Notes                                                             |
| ------ | ------------------------- | ------------- | ----------------------------------------------------------------- |
| `POST` | `/connect/token`          | `synthetic`   | OAuth2 `client_credentials` with demo credentials only.           |
| `POST` | `/EnlacePago`             | `spec-based`  | Accepts `CrearEnlaceDto`; amount in USD; returns local URLs.      |
| `GET`  | `/EnlacePago/{id}`        | `spec-based`  | Stored state, USD amount and transactions; 404 when unknown.      |
| `GET`  | `/EnlacePago`             | `approximate` | Paged listing with `Ids`, `Activo` and `Nombre` filters.          |
| `POST` | `/TransaccionCompra`      | `spec-based`  | Card fields accepted but never stored or logged.                  |
| `GET`  | `/TransaccionCompra/{id}` | `spec-based`  | `TransactionDetail` with `resultadoTransaccion` and `esAprobada`. |
| `GET`  | `/TransaccionCompra`      | `approximate` | Paged listing with result and email filters.                      |
| `POST` | `/webhooks` (outbound)    | `synthetic`   | Signed webhook; automatic delivery only for approved payments.    |

All responses include the local headers `x-lab-simulation: true` and `x-lab-contract-version`. No non-contract fields are added to Wompi payloads.

## Scenarios

A scenario applies to the next matching request; it is one-shot unless `persistent: true` or `remaining` is greater than 1.

```json
{
  "provider": "wompi-sv",
  "scenario": "timeout_after_commit",
  "when": { "method": "POST", "path": "/TransaccionCompra" },
  "params": { "delayMs": 31000 },
  "seed": 42
}
```

| Scenario                | Effect                                                                        |
| ----------------------- | ----------------------------------------------------------------------------- |
| `approved`              | Approves the next transaction and triggers a signed webhook if configured.    |
| `declined`              | Declines the next transaction; no automatic approval webhook is emitted.      |
| `auth_401`              | The next OAuth request fails with `401 invalid_client`.                       |
| `validation_400`        | The next matching request fails with HTTP 400.                                |
| `provider_500`          | The next matching request fails with HTTP 500.                                |
| `rate_limit_429`        | The next matching request fails with HTTP 429 and `Retry-After`.              |
| `timeout_before_commit` | Waits `delayMs` (31 s by default) and returns 504 without committing state.   |
| `timeout_after_commit`  | Commits the operation, then waits `delayMs` so the client times out.          |
| `duplicate_webhook`     | Delivers the same signed webhook twice.                                       |
| `delayed_webhook`       | Delivers the webhook after `delayMs`.                                         |
| `invalid_signature`     | Delivers a webhook signed with an invalid secret.                             |
| `lost_webhook`          | Records the delivery as `dropped` and sends nothing.                          |
| `out_of_order_webhook`  | Delivers the signed approval first, then a stale synthetic `Pendiente` event. |

To simulate token delay or expiration, target `/connect/token` with the `approved` scenario and `params.delayMs` / `params.expiresIn`.

## Webhooks and security

- Signature: `wompi_hash` = HMAC-SHA256 hex over the raw JSON body using the lab fake secret (`lab_webhook_secret_demo` by default).
- Headers: every delivery carries `x-lab-simulation: true`; synthetic events (declined, pending or manual admin delivery) also carry `x-lab-synthetic-event: true`.
- Explicit separation: only approved payments emit automatic webhooks. Declined or pending notifications are synthetic tools and are not presented as real Wompi behavior.
- Allowed destinations: loopback only, plus hosts in `allowedWebhookHosts` or the configured URL host. Any other destination is `blocked` with `attempts: 0` to prevent SSRF. Redirects are not followed and requests time out after 5 seconds.
- Redaction: request logs hide card numbers, CVV, secrets and tokens.

## Admin API and CLI

| Method | Path                              | Purpose                                     |
| ------ | --------------------------------- | ------------------------------------------- |
| `GET`  | `/_lab/health`                    | Status, contract version and virtual clock. |
| `PUT`  | `/_lab/scenario`                  | Prepare the next scenario.                  |
| `POST` | `/_lab/reset`                     | Reset state, seed and clock.                |
| `POST` | `/_lab/transactions/{id}/advance` | Run a legal state transition.               |
| `POST` | `/_lab/webhooks/{id}/deliver`     | Explicit synthetic delivery or re-delivery. |
| `GET`  | `/_lab/requests`                  | Redacted request log.                       |
| `GET`  | `/_lab/transactions`              | Simulated transaction state.                |
| `GET`  | `/_lab/webhooks`                  | Webhook deliveries and their result.        |
| `POST` | `/_lab/clock/advance`             | Advance the virtual clock in milliseconds.  |

```bash
wompikit-lab scenario timeout_after_commit --delay-ms 100
wompikit-lab inspect requests --limit 20
wompikit-lab inspect transactions
wompikit-lab reset --seed 42
```

## Test kit for Vitest

```ts
import { startTestLab } from "@wompikit/integration-lab";

const lab = await startTestLab({ seed: 42 });
lab.setScenario("declined");

// lab.restUrl and lab.authUrl use ephemeral loopback ports.
// Direct inspection: lab.getTransactions(), lab.getWebhooks(), lab.getRequests(),
// lab.advanceClock(ms), lab.deliverWebhook(txId), lab.waitForWebhooks({ count: 2 }).
await lab.close();
```

Runnable samples live in `packages/integration-lab/examples/`: Vitest with webhook deduplication, a plain `fetch` HTTP client, a Python client, a `WompiClient` script and a GitHub Actions workflow.

## Limits

- Emulation is not authorization: an approved transaction in the lab does not represent received funds.
- Only El Salvador (`wompi-sv`) and the P0 scope are implemented; there is no fictitious 3DS, configurable retry policy, OpenAPI drift check, web UI or trace export.
- Out of scope: real charges, payouts, split payments, real bank authentication, PCI certification and proxying to production.
- SQLite persistence is optional and relies on `better-sqlite3`; memory is the default mode.

For the audit, engine decision, contracts and test mapping, see `docs/integration-lab/implementation-log.md` and the package README.
