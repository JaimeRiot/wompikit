---

title: "@wompikit/webhooks"
description: Reference for the cryptographic verification functions and the webhook event parser.
---

`@wompikit/webhooks` is a lightweight package tailored for edge runtimes (Cloudflare Workers, Vercel Edge) and traditional Node.js servers.

## Cryptographic Functions

### `verifyWebhookSignature(input: VerifyWebhookSignatureInput): WompiWebhookPayload`

Computes the hex HMAC-SHA256 of the raw body with the API Secret and compares it in constant time against the received signature (`crypto.timingSafeEqual`).

```typescript
export interface VerifyWebhookSignatureInput {
  payload: string; // Raw, unparsed body
  signature: string; // Value of the "wompi_hash" header
  secret: string; // Application API Secret
  tolerance?: number; // Replay window in seconds (defaults to 300; 0 disables it)
}
```

- Throws `WebhookError` with code `WEBHOOK_INVALID_SIGNATURE`, `WEBHOOK_EXPIRED`, or `WEBHOOK_MALFORMED`.
- Returns the parsed and verified `WompiWebhookPayload` object.
- The payload must be a JSON object: a correctly signed `null`, array, or primitive is rejected with `WEBHOOK_MALFORMED`.

---

### `generateWebhookSignature(payload: string, secret: string): string`

Generates the hex HMAC-SHA256 signature for a payload. Useful for unit tests and local simulations.

```typescript
const signature = generateWebhookSignature(rawBody, process.env.WOMPI_WEBHOOK_SECRET!);
```

---

## Event Parser

### `parseWebhook(payload: WompiWebhookPayload): ParsedWebhookEvent`

Maps the verified payload into a discriminated union based on `ModuloUtilizado` and `ResultadoTransaccion`. The types it can emit are:

- `transaction.approved`
- `transaction.declined`
- `transaction.pending`
- `recurring.subscription_charged`
- `recurring.subscription_failed`

:::caution
Wompi **only sends webhooks for successful transactions**, so in practice the parser emits `transaction.approved` (or `recurring.subscription_charged` for recurring link charges). The other types exist as a defense against unexpected values. There are no refund, dispute, or subscription lifecycle events: see [Wompi SV API Limitations](/en/guides/limitations#7-webhooks-successful-transactions-only).
:::

---

## Per-Event Handlers

### `createWebhookHandler(config): WebhookHandler`

```typescript
export interface WebhookHandlerConfig {
  secret: string;
  tolerance?: number;
  onError?: (err: WebhookError) => void;
}
```

```typescript
import { createWebhookHandler } from "@wompikit/webhooks";

const handler = createWebhookHandler({
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
  tolerance: 300,
  onError: (err) => console.error("Rejected webhook:", err.code),
});

handler.on("transaction.approved", (event) => {
  console.log("Payment approved:", event.data.IdTransaccion, event.data.Monto);
});

// In your HTTP endpoint:
const event = await handler.handle(rawBody, signature);
```

`handle` verifies the signature, parses the event, runs the registered handlers, and returns the event. If verification fails, it throws `WebhookError`.

---

## Boolean Validator

### `new WebhookValidator({ secret, tolerance }).verify(payload, signature): boolean`

A variant that returns `true`/`false` instead of throwing. Useful in middleware:

```typescript
import { WebhookValidator } from "@wompikit/webhooks";

const validator = new WebhookValidator({ secret: process.env.WOMPI_WEBHOOK_SECRET! });

if (!validator.verify(rawBody, signature)) {
  return new Response("Invalid signature", { status: 400 });
}
```

---

## Redirect Hash Validation

### `verifyRedirectHash(input): RedirectVerificationResult`

Verifies the `hash` parameter Wompi appends to the redirect URL without throwing: it returns `{ valid, variant, params, signedPayload, expectedHash, receivedHash, reason? }`.

```typescript
export interface VerifyRedirectHashInput {
  url?: string | URL; // Full URL (or just the query string)
  params?: RedirectParams; // Alternative when you already extracted them
  secret: string; // The application's API Secret
  variant?: "api" | "payment_link"; // Auto-detected when omitted
}
```

- The `api` variant signs `idTransaccion + monto + esReal + formaPago + esAprobada + codigoAutorizacion + mensaje`; the `payment_link` variant signs `identificadorEnlaceComercio + idTransaccion + idEnlace + monto`. Absent parameters are skipped.
- `assertRedirectHash(input)` does the same but throws a `WebhookError` (`REDIRECT_INVALID_HASH`) when the hash is invalid, and returns `RedirectParams`.
- `computeRedirectHash(params, secret, variant?)`, `extractRedirectParams(url)`, `detectRedirectVariant(params)` and `buildRedirectHashPayload(params, variant)` are available separately.
- **It must run server-side**: the key is the API Secret and must never reach the browser.
- The comparison is timing-safe and case-insensitive on the hex digest.

---

## Error Codes

| Code                        | Meaning                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------- |
| `WEBHOOK_INVALID_SIGNATURE` | The signature does not match or is missing.                                        |
| `WEBHOOK_EXPIRED`           | `FechaTransaccion` falls outside the tolerance window.                             |
| `WEBHOOK_MALFORMED`         | The payload is not a valid string, is not parseable JSON, or is not a JSON object. |
| `REDIRECT_INVALID_HASH`     | The redirect URL `hash` does not match the computed one.                           |
| `REDIRECT_MALFORMED`        | The redirect URL could not be read (missing `url`/`params` or secret).             |
