---

title: "@wompikit/core"
description: Reference for the WompiClient class, its resources, and utilities in @wompikit/core.
---

`@wompikit/core` provides the HTTP client and resource wrappers for the Wompi El Salvador API.

## `WompiClient` Class

### Constructor

```typescript
new WompiClient(config: WompiClientConfig)
```

```typescript
export interface WompiClientConfig {
  clientId: string;
  clientSecret: string;
  region?: "sv" | "gt" | "pa"; // Defaults to "sv"; gt/pa throw WOMPIKIT_CONFIG_INVALID unless both apiBaseUrl and authBaseUrl are provided
  audience?: string; // Defaults to "wompi_api"
  baseUrl?: string; // Overrides both the REST API and the OAuth server (legacy); no default
  apiBaseUrl?: string; // Overrides only the REST API URL (takes precedence over baseUrl)
  authBaseUrl?: string; // Overrides only the OAuth server URL (takes precedence over baseUrl)
  retry?: Partial<RetryConfig>;
  timeoutMs?: number; // Defaults to 60000 (60s)
  fetch?: typeof fetch;
  onRequest?: (req: Request) => void;
  onResponse?: (res: Response) => void;
  onError?: (err: WompiError) => void;
}
```

`baseUrl`, `apiBaseUrl`, and `authBaseUrl` must use `https:` (or `http://localhost` for local development); any other URL triggers a `console.warn`. `apiBaseUrl` and `authBaseUrl` take precedence over `baseUrl` and replace only their endpoint. Because `baseUrl` also replaces the OAuth server, pointing it at an API proxy breaks token requests: use `apiBaseUrl` and/or `authBaseUrl` when only one endpoint should change. Only `sv` is reachable; `gt`/`pa` throw `WOMPIKIT_CONFIG_INVALID` unless both `apiBaseUrl` and `authBaseUrl` (or `baseUrl`) are provided.

`RetryConfig` defines `maxAttempts` (3 by default), `baseMs` (500), `maxMs` (5000), `retryableStatusCodes` (`[429, 500, 502, 503, 504]`), and `retryableMethods` (`["GET"]` by default).

:::caution
The SDK **only retries `GET`**. Wompi implements no server-side idempotency (it ignores `Idempotency-Key`), so retrying a write can duplicate it: a `POST /Tokenizacion` that times out after 60s still creates the token, and the retry would create a second one. A `POST`/`PUT`/`PATCH`/`DELETE` that fails on timeout, network error, or `5xx`/`429` is attempted **exactly once**; if you need to retry it, do so manually after confirming the state with a read. You may widen `retryableMethods` for endpoints you know are safe to repeat.
:::

### Timeouts and cancellation

- `timeoutMs` bounds the whole attempt: from sending the request until the response body has been fully read, including error bodies. If the server sends headers and then stalls the body, the request is aborted when the limit expires. A `GET` that times out while reading the body is retried according to `RetryConfig`; writes are never retried.
- `options.signal` (`RequestOptions`) cancels an in-flight request. If the signal is already aborted before the attempt starts, the SDK rejects with `WompiError` (`WOMPIKIT_NETWORK_ERROR`, message `Request aborted by the caller: …`) without calling `fetch` or requesting a token. If it is aborted while the OAuth2 token is being requested, the request is not sent either. The listener registered on the signal is removed when each attempt ends, so reusing the same signal across requests is safe.

### Available Resources

| Property             | Endpoints                               | Description                                                                                                                                                                               |
| -------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wompi.paymentLinks` | `/EnlacePago`                           | Create, list (with validity, name, application, active and id filters), fetch, update, activate/deactivate, and manage images (`multipart/form-data`, with `esPrincipal`).                |
| `wompi.recurring`    | `/EnlacePagoRecurrente`                 | Recurring payment links, subscribers, deactivation, and image management.                                                                                                                 |
| `wompi.transactions` | `/TransaccionCompra`                    | Create (with or without 3DS, tokenized, or VISA Direct), list (with date, amount, account, payment method, result, email and application filters), fetch, and void VISA Direct transfers. |
| `wompi.tokenization` | `/Tokenizacion`                         | Tokenize cards, list tokenized cards (paged), and delete them.                                                                                                                            |
| `wompi.qr`           | `/TransaccionCompra/PagoQr`             | Create and finalize QR Wompi payment transactions.                                                                                                                                        |
| `wompi.bitcoin`      | `/TransaccionCompra/Bitcoin`            | Create Bitcoin payment transactions.                                                                                                                                                      |
| `wompi.quickPay`     | `/TransaccionCompra/Quick-pay`          | Create Quick Pay charges (QR generated from a link).                                                                                                                                      |
| `wompi.account`      | `/Cuenta`                               | Fetch the account, delete it, and update its address.                                                                                                                                     |
| `wompi.business`     | `/Aplicativo`                           | Application data (`get`, `getById`) and mPOS activation.                                                                                                                                  |
| `wompi.tapOnPhone`   | `/Cuenta/{idAplicativo}/TapOnPhone`     | Enroll or remove a Tap on Phone device.                                                                                                                                                   |
| `wompi.mpos`         | `/Mpos`, `/TransaccionCompra/Mpos`      | Request, register, activate, and deactivate terminals; chip or stripe charges; multipart signature upload; receipt emailing.                                                              |
| `wompi.statistics`   | `/TransaccionCompra/estadistica/diaria` | Daily transaction statistics.                                                                                                                                                             |
| `wompi.receipts`     | `/TransaccionCompra/{id}/comprobante`   | Transaction receipt.                                                                                                                                                                      |
| `wompi.regions`      | `/api/Regiones`                         | ISO regions (departments and municipalities) for addresses.                                                                                                                               |

The instance also exposes `wompi.authManager` (OAuth2 token management) and `wompi.httpClient` (low-level HTTP client).

---

## Money Utilities

### `toCents(amountInDollars: number): number`

Converts floating point dollar amounts to integer cents with math rounding.

```typescript
toCents(12.99); // 1299
```

### `toDecimal(cents: number): number`

Converts integer cents to a 2-decimal floating point number.

```typescript
toDecimal(1299); // 12.99
```

### `formatMoney(cents: number, currency?: string, locale?: string): string`

Formats cents as a localized currency string (`USD` and `es-SV` by default).

```typescript
formatMoney(1299); // "$12.99"
```

---

## Error Handling

Every operation throws `WompiError`, with `code`, `statusCode`, `retriable`, and `messageLocalized`:

```typescript
import { WompiClient, WompiError } from "@wompikit/core";

try {
  await wompi.paymentLinks.get("enl_missing");
} catch (err) {
  if (err instanceof WompiError) {
    console.error(err.code, err.statusCode, err.retriable, err.messageLocalized);
  }
}
```

Available codes: `WOMPIKIT_CONFIG_INVALID`, `WOMPIKIT_AUTH_FAILED`, `WOMPIKIT_NETWORK_ERROR`, `WOMPIKIT_RATE_LIMITED`, `WOMPIKIT_BAD_REQUEST`, `WOMPIKIT_SERVER_ERROR`, `WOMPIKIT_VALIDATION_ERROR`, `WOMPIKIT_WEBHOOK_INVALID`, `WOMPIKIT_IDEMPOTENCY_CONFLICT`, `WOMPIKIT_NOT_SUPPORTED`, and `WOMPIKIT_UNKNOWN`.
