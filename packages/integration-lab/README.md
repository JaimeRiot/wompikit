# @wompikit/integration-lab

> **Experimental package (private, not published to npm).** Integration Lab SV is a local, stateful
> emulator of the Wompi El Salvador REST and OAuth APIs for deterministic tests and CI.
>
> **Simulation only.** It never contacts Wompi, never moves real money, rejects real credentials and
> never proxies to production. It is inspired by the local developer experience of LocalStack but is
> **not** an extension, affiliation or product of LocalStack. It is not affiliated with Wompi either.

## What it does

- Two local HTTP listeners: a REST API (default `127.0.0.1:4010`) and an OAuth2 token endpoint
  (default `127.0.0.1:4011`). Point any HTTP client, or `WompiClient`, at them.
- Stateful payment links, transactions and a strict state machine
  (`created -> pending -> approved | declined | expired`).
- Deterministic IDs and timestamps via a seeded PRNG and a virtual clock.
- Signed test webhooks (`wompi_hash`, HMAC-SHA256 over the raw body) with injectable failures:
  duplicate, delayed, lost, out-of-order and invalid signature.
- Admin API and CLI to set scenarios, seed data, advance the clock, reset state and inspect redacted
  requests.
- Optional SQLite snapshot persistence for local development.

## Quick start (from the monorepo)

```bash
pnpm install
pnpm --filter @wompikit/integration-lab build

# Start the emulator (REST :4010, OAuth :4011)
node packages/integration-lab/dist/cli.js start
# or: pnpm --filter @wompikit/integration-lab start
```

The CLI prints the URLs, demo credentials and a ready-to-paste `WompiClient` snippet:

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

The SDK needs no changes: `apiBaseUrl` and `authBaseUrl` already exist in `WompiClientConfig`.

### Docker Compose

```bash
cd packages/integration-lab
docker compose up --build
```

Ports are published on `127.0.0.1` only. Inside the container the process binds `0.0.0.0`, which
requires an admin token; the Compose file sets a demo token (`LAB_ADMIN_TOKEN`, override it for
shared machines) and expects it in the `x-lab-admin-token` header for `/_lab/*` requests other than
health and the simulated checkout.

## Demo credentials and secrets

| Value                  | Default                                            |
| ---------------------- | -------------------------------------------------- |
| OAuth client id        | `demo_client_id`                                   |
| OAuth client secret    | `demo_secret`                                      |
| Webhook signing secret | `lab_webhook_secret_demo` (fake, lab-only)         |
| Admin token            | unset on loopback; mandatory for non-loopback bind |

Any credential pair other than the configured demo pair is rejected with `401 invalid_client` and
the error description states that real credentials are never forwarded.

Browser CORS is restricted: when bound to loopback, only loopback origins (`127.0.0.1`, `localhost`, `::1`) are reflected with `Access-Control-Allow-Origin`, plus exact origins listed in `corsOrigins` / `LAB_CORS_ORIGINS` (comma-separated). Wildcard origins are never emitted. This lets the Playground UI at `http://127.0.0.1:3001` call the local Lab at `http://127.0.0.1:4010` without exposing the API to arbitrary websites.

## Emulated endpoints and fidelity

Contract version `1.0.0`, verified at `2026-12-22` (`LAB_CONTRACT_VERSION` / `LAB_CONTRACT_VERIFIED_AT`).
Every endpoint is labelled in `LAB_ENDPOINTS`:

| Method | Path                      | Fidelity      | Notes                                                                 |
| ------ | ------------------------- | ------------- | --------------------------------------------------------------------- |
| `POST` | `/connect/token`          | `synthetic`   | OAuth2 `client_credentials` with demo credentials only.               |
| `POST` | `/EnlacePago`             | `spec-based`  | Accepts `CrearEnlaceDto`; amount in USD; returns local checkout URLs. |
| `GET`  | `/EnlacePago/{id}`        | `spec-based`  | Stored state, USD amount, simulated transactions; 404 when unknown.   |
| `GET`  | `/EnlacePago`             | `approximate` | Paged listing with `Ids`, `Activo` and `Nombre` filters.              |
| `POST` | `/TransaccionCompra`      | `spec-based`  | Card fields accepted but never stored or logged; amount in USD.       |
| `GET`  | `/TransaccionCompra/{id}` | `spec-based`  | `TransactionDetail` with `resultadoTransaccion` and `esAprobada`.     |
| `GET`  | `/TransaccionCompra`      | `approximate` | Paged listing with result and customer email filters.                 |
| `POST` | `/webhooks` (outbound)    | `synthetic`   | Signed test webhook; automatic delivery only for approved payments.   |
| `GET`  | `/_lab/checkout/{id}`     | `synthetic`   | HTML checkout labelled «SIMULACIÓN — NO ES UN PAGO REAL».             |
| `POST` | `/_lab/checkout/{id}/pay` | `synthetic`   | Approve or decline the simulated payment (form or JSON).              |

Amounts are stored internally as integer cents and serialized in USD (for example `2.5`, never
`250`). All responses include the local headers `x-lab-simulation: true` and
`x-lab-contract-version`; no non-contract fields are added to Wompi payloads.

## Admin API

All routes are local lab tools, not Wompi endpoints. When `adminToken` is configured, every
`/_lab/*` route except `/_lab/health` and `/_lab/checkout/*` requires `x-lab-admin-token`.

| Method   | Route                             | Purpose                                               |
| -------- | --------------------------------- | ----------------------------------------------------- |
| `GET`    | `/_lab/health`                    | Readiness, contract version and virtual time.         |
| `GET`    | `/_lab/state`                     | Seed, clock, active scenario and counts.              |
| `GET`    | `/_lab/scenarios`                 | Scenario catalog.                                     |
| `PUT`    | `/_lab/scenario`                  | Prepare the next scenario (one-shot by default).      |
| `DELETE` | `/_lab/scenario`                  | Clear the active scenario.                            |
| `POST`   | `/_lab/reset`                     | Reset state, seed and virtual clock.                  |
| `GET`    | `/_lab/requests?limit=N`          | Redacted request log (newest last, max 500).          |
| `GET`    | `/_lab/transactions`              | Transactions with history and internal state.         |
| `GET`    | `/_lab/links`                     | Payment links.                                        |
| `GET`    | `/_lab/webhooks`                  | Webhook deliveries and their status.                  |
| `POST`   | `/_lab/transactions/{id}/advance` | Legal state transition (`pending`, `approved`, ...).  |
| `POST`   | `/_lab/webhooks/{id}/deliver`     | Explicit (synthetic) webhook delivery or re-delivery. |
| `POST`   | `/_lab/clock/advance`             | Advance the virtual clock in milliseconds.            |
| `POST`   | `/_lab/seed`                      | Seed synthetic transactions.                          |

## Scenarios

Set a scenario before the matching request. It applies to the next matching call unless `persistent`
is `true` or `remaining` is greater than 1.

```json
{
  "provider": "wompi-sv",
  "scenario": "timeout_after_commit",
  "when": { "method": "POST", "path": "/EnlacePago" },
  "params": { "delayMs": 31000 },
  "seed": 42
}
```

| Scenario                | Category | Effect                                                                        |
| ----------------------- | -------- | ----------------------------------------------------------------------------- |
| `approved`              | outcome  | Next transaction is approved and triggers a signed webhook if configured.     |
| `declined`              | outcome  | Next transaction is declined; no automatic approval webhook.                  |
| `auth_401`              | auth     | Next OAuth token request fails with `401 invalid_client`.                     |
| `validation_400`        | error    | Next matching request fails with HTTP 400.                                    |
| `provider_500`          | error    | Next matching request fails with HTTP 500.                                    |
| `rate_limit_429`        | error    | Next matching request fails with HTTP 429 and `Retry-After`.                  |
| `timeout_before_commit` | timeout  | Waits `delayMs` (default 31 s) and returns 504 without committing state.      |
| `timeout_after_commit`  | timeout  | Commits the operation, then waits `delayMs` so the client times out.          |
| `duplicate_webhook`     | webhook  | Delivers the same signed webhook twice.                                       |
| `delayed_webhook`       | webhook  | Delivers the webhook after `delayMs`.                                         |
| `invalid_signature`     | webhook  | Delivers a webhook signed with an invalid secret.                             |
| `lost_webhook`          | webhook  | Records the delivery as `dropped` and sends nothing.                          |
| `out_of_order_webhook`  | webhook  | Delivers the signed approval first, then a stale synthetic `Pendiente` event. |

For OAuth delays and token TTLs, target `/connect/token` with the `approved` scenario:

```json
{
  "scenario": "approved",
  "when": { "method": "POST", "path": "/connect/token" },
  "params": { "delayMs": 250, "expiresIn": 60 }
}
```

Scenario names that modify webhooks also apply when the payment link is created, so a link can carry
duplicate, delayed, lost, out-of-order or invalid-signature behavior to its simulated payments.

## Webhooks

- Signed with `wompi_hash` = HMAC-SHA256 hex over the raw JSON body using the lab fake secret.
- Verify with `verifyLabWebhook` (wraps `@wompikit/webhooks` `verifyWebhookSignature`) or directly
  with `verifyWebhookSignature`.
- Every delivery carries `x-lab-simulation: true`. Synthetic events (declined/pending deliveries
  triggered explicitly from the admin API or the out-of-order scenario) also carry
  `x-lab-synthetic-event: true`.
- Automatic delivery happens only for approved payments. Declined and pending notifications are
  explicit synthetic tools, not presented as real Wompi behavior.
- Destinations are restricted to loopback hosts or hosts explicitly allowlisted through
  `allowedWebhookHosts` / the host of the configured `webhookUrl`. Other destinations are recorded
  as `blocked` with `attempts: 0` (SSRF guard). Redirects are not followed and requests time out
  after 5 seconds.

## Test kit (Vitest / Node)

```ts
import { WompiClient } from "@wompikit/core";
import { startTestLab, verifyLabWebhook } from "@wompikit/integration-lab";
import { afterAll, beforeAll, expect, it } from "vitest";

let lab: Awaited<ReturnType<typeof startTestLab>>;
let client: WompiClient;

beforeAll(async () => {
  lab = await startTestLab({ seed: 42 });
  client = new WompiClient({
    clientId: "demo_client_id",
    clientSecret: "demo_secret",
    region: "sv",
    apiBaseUrl: lab.restUrl,
    authBaseUrl: lab.authUrl,
  });
});

afterAll(async () => {
  await lab.close();
});

it("approves a simulated payment", async () => {
  lab.setScenario("approved");
  const tx = await client.transactions.create({
    monto: 2.5,
    emailCliente: "buyer@example.invalid",
    nombreCliente: "Buyer",
  });
  expect(tx.esAprobada).toBe(true);

  const fetched = await client.transactions.get(tx.idTransaccion);
  expect(fetched.resultadoTransaccion).toBe("ExitosaAprobada");
});
```

`startTestLab` listens on ephemeral loopback ports (`restPort: 0`, `authPort: 0`) and exposes the
in-process emulator for direct assertions: `getRequests()`, `getTransactions()`, `getWebhooks()`,
`findTransaction(id)`, `advanceTransaction(id, to)`, `advanceClock(ms)`, `seedTransactions(...)`,
`deliverWebhook(...)` and `waitForWebhooks({ count })`.

## CLI

```bash
wompikit-lab start [options]
wompikit-lab health
wompikit-lab scenario <name> [--method POST --path /TransaccionCompra --delay-ms 100]
wompikit-lab reset [--seed 42] [--initial-time 2026-12-22T00:00:00.000Z]
wompikit-lab inspect [state|requests|transactions|webhooks|links|health] [--limit 50]
wompikit-lab seed [--count 3] [--amount 10] [--result approved|declined|pending]
```

Client commands accept `--admin-url` (default `http://127.0.0.1:4010`) and `--token` (or
`LAB_ADMIN_TOKEN`).

### Configuration

| Environment variable        | CLI flag               | Default                       |
| --------------------------- | ---------------------- | ----------------------------- |
| `LAB_REST_PORT`             | `--rest-port`          | `4010`                        |
| `LAB_AUTH_PORT`             | `--auth-port`          | `4011`                        |
| `LAB_HOST`                  | `--host`               | `127.0.0.1`                   |
| `LAB_ADMIN_TOKEN`           | `--admin-token`        | unset                         |
| `LAB_CLIENT_ID`             | —                      | `demo_client_id`              |
| `LAB_CLIENT_SECRET`         | —                      | `demo_secret`                 |
| `LAB_WEBHOOK_SECRET`        | `--webhook-secret`     | `lab_webhook_secret_demo`     |
| `LAB_WEBHOOK_URL`           | `--webhook-url`        | unset                         |
| `LAB_ALLOWED_WEBHOOK_HOSTS` | `--allow-webhook-host` | empty (loopback always)       |
| `LAB_CORS_ORIGINS`          | —                      | empty (loopback origins only) |
| `LAB_PUBLIC_BASE_URL`       | `--public-base-url`    | request origin                |
| `LAB_INITIAL_TIME`          | `--initial-time`       | current time                  |
| `LAB_SEED`                  | `--seed`               | `42`                          |
| `LAB_STORE`                 | `--store`              | `memory`                      |
| `LAB_DB_PATH`               | `--db`                 | unset (required for `sqlite`) |

Binding to a non-loopback host without an admin token fails at startup.

## Persistence

Memory is the default. With `store: "sqlite"` (or `LAB_STORE=sqlite` plus `LAB_DB_PATH`) the whole
state is stored as a JSON snapshot in a SQLite table through the optional `better-sqlite3`
dependency. If the native module is unavailable, startup fails with a clear error; memory mode keeps
working.

## Fixtures

`fixtures/` contains representative, synthetic JSON payloads without personal data:

- `create-payment-link.json`
- `create-transaction.json`
- `webhook-approved.json`
- `webhook-declined-synthetic.json`
- `scenario-timeout-after-commit.json`
- `scenario-duplicate-webhook.json`

## Security and limits

- Simulation is not bank authorization: an approved transaction does not represent received funds.
- No PAN, CVV, secrets or tokens are stored or logged; request logs redact sensitive keys.
- Card fields sent to `POST /TransaccionCompra` are accepted for contract compatibility and discarded.
- Only loopback binds by default; remote binds require an admin token; webhook targets are
  allowlisted to prevent SSRF.
- Out of scope: real charges, payouts, split payments, real 3DS/bank authentication, PCI
  certification, proxying to production or storing real credentials.
- P1 ideas not implemented yet: fictitious 3DS flow, configurable replay/delivery policy, OpenAPI
  drift checks, web inspection UI and trace export.

## Related documents

- `docs/integration-lab/implementation-log.md` — audit, engine decision, contracts and test mapping.
- `apps/docs/src/content/docs/es/guides/integration-lab.md` and `en/guides/integration-lab.md`.
- `examples/` — Vitest, Node HTTP, WompiKit and GitHub Actions samples.
