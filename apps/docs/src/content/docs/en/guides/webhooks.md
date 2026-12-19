---

title: Webhooks & Cryptographic Verification
description: Securely receiving payment notifications with HMAC validation and redirect URL verification.
---

Webhooks are the primary way to learn that a payment was completed. Wompi sends an HTTP POST request to the URL configured on your application (or in the `configuracion` of a link or transaction) when a **transaction succeeds**.

:::caution
Wompi **only notifies successful transactions**. There are no webhooks for declined or pending transactions, refunds, disputes, or subscription events. See [Wompi SV API Limitations](/en/guides/limitations#7-webhooks-successful-transactions-only).
:::

## Webhook Payload

```json
{
  "IdCuenta": "980b36e6-15ab-463f-4444-ada3e396fe48",
  "FechaTransaccion": "2026-03-10T21:27:03.3403497-06:00",
  "Monto": 25.5,
  "ModuloUtilizado": "BotonPago",
  "FormaPagoUtilizada": "PagoNormal",
  "IdTransaccion": "2bedafea-0924-49f0-927d-8c638e193990",
  "ResultadoTransaccion": "ExitosaAprobada",
  "CodigoAutorizacion": "ba7dbfd3-50d1-403c-bbfd-d3be5dc766f8",
  "IdIntentoPago": "c6e10505-cada-4ae7-9892-d8786b7f455f",
  "Cantidad": 1,
  "EsProductiva": false,
  "Aplicativo": { "Nombre": "My Store", "Url": "https://mystore.com", "Id": "d432aef2-..." },
  "EnlacePago": {
    "Id": 66,
    "IdentificadorEnlaceComercio": "ORD-1001",
    "NombreProducto": "Blue Shirt"
  },
  "cliente": { "Nombre": "Jane Doe", "Email": "jane@example.com" }
}
```

- `EsProductiva` reflects the application mode according to Wompi's documentation. **Do not use it as the only signal** to detect development mode: its value has not been independently verified, and the API's `esReal` flag came back `true` with the business in development (verified 2026-09-27). Use `estaProductivo` from `business.get()`.
- `EnlacePago` is `null` when the payment did not originate from a payment link.
- `Monto` is in **USD** (dollars, not cents): a `$2.50` payment arrives as `2.5` (verified with a real webhook on 2026-09-27). Do not divide it by 100.

---

## Why Verify the Signature?

Without signature validation, an attacker could POST spoofed payment payloads to your endpoint.

`@wompikit/webhooks` protects your system with:

1. **HMAC-SHA256 signature**: Wompi includes the `wompi_hash` header with the hex HMAC-SHA256 of the **raw body**, using your application's **API Secret** as the key. The SDK verifies it with `crypto.timingSafeEqual` to defeat timing attacks.
2. **Tolerance window**: `verifyWebhookSignature` rejects payloads whose `FechaTransaccion` falls outside the `tolerance` window in seconds (300 by default), as replay protection against old webhooks. This is a **WompiKit** policy, not a Wompi requirement, and it is measured against `FechaTransaccion` (when the charge happened), not against the delivery time: if you receive delayed or retried notifications (slow 3DS, for example), raise `tolerance` or pass `0` to disable it.

:::danger
Read the **raw** body (unparsed) before verifying. Any re-serialization changes the hash.
:::

---

## Next.js (App Router: `app/api/webhooks/route.ts`)

```typescript
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("wompi_hash") || "";

  try {
    // 1. Cryptographically verify the raw body
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
      tolerance: 300,
    });

    // 2. Parse into a strongly-typed discriminated union
    const event = parseWebhook(payload);

    switch (event.type) {
      case "transaction.approved": {
        console.log(`Payment ${event.data.IdTransaccion} approved for $${event.data.Monto}`);
        if (!event.data.EsProductiva) {
          console.log("Test transaction: the customer was not charged");
        }
        // Persist to your database and provision the order
        break;
      }

      default: {
        console.warn("Unexpected event:", event.type);
      }
    }

    // 3. Respond 200 fast: do not run heavy work before responding
    return Response.json({ received: true });
  } catch (error) {
    console.error("Webhook security failure:", error);
    return Response.json({ error: "Invalid signature or expired timestamp" }, { status: 400 });
  }
}
```

The `WOMPI_WEBHOOK_SECRET` environment variable must contain your Wompi application's **API Secret** (the same `clientSecret`), which is the key Wompi uses to compute the HMAC.

:::note
`parseWebhook` may classify a recurring link charge as `recurring.subscription_charged` (based on `ModuloUtilizado`), and handles `transaction.declined` / `transaction.pending` defensively. Wompi does not emit those values in practice: its webhooks correspond to successful transactions.
:::

---

## Express

```typescript
import express from "express";
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

const app = express();

// IMPORTANT: the raw body must be a Buffer or unparsed string
app.post("/api/webhooks", express.raw({ type: "application/json" }), (req, res) => {
  const rawBody = req.body.toString("utf8");
  const signature = req.headers["wompi_hash"] as string;

  try {
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
    });

    const event = parseWebhook(payload);
    console.log("Payment approved:", event.data.IdTransaccion);

    res.status(200).json({ received: true });
  } catch (err) {
    res.status(400).json({ error: "Invalid signature" });
  }
});
```

---

## Per-Event Handlers

You can also register typed handlers with `createWebhookHandler`:

```typescript
import { createWebhookHandler } from "@wompikit/webhooks";

const handler = createWebhookHandler({
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
  tolerance: 300,
});

handler.on("transaction.approved", (event) => {
  console.log("Payment approved:", event.data.IdTransaccion, event.data.Monto);
  // Enqueue heavy work and respond 200 as soon as possible
});

// In your HTTP endpoint:
const event = await handler.handle(rawBody, signature);
```

---

## Retries and Confirmation

- Wompi states that delivery retries exist, but **publishes no policy** (attempt count or intervals).
- Respond `200` as fast as possible and process the event asynchronously if your logic is heavy.
- The webhook is not the only source of truth: if something does not add up, query the transaction with `GET /TransaccionCompra/{id}` (see [Transactions](/en/guides/transactions#retrieve-a-transaction-by-id)).

---

## Validating Redirect URL Parameters

Besides the webhook, Wompi appends result parameters to the redirect URL (`urlRedirect`). The parameters and the hash concatenation order **depend on the payment origin**:

| Origin                         | URL parameters                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| API (`/TransaccionCompra/3Ds`) | `idTransaccion`, `monto`, `esReal`, `formaPago`, `esAprobada`, `codigoAutorizacion`, `mensaje`, `hash` |
| Payment link (`/EnlacePago`)   | `identificadorEnlaceComercio`, `idTransaccion`, `idEnlace`, `monto`, `hash`                            |

The `hash` is the hex HMAC-SHA256 of the concatenation of the parameters **in this exact order**, using the API Secret as the key:

1. **API**: `idTransaccion + monto + esReal + formaPago + esAprobada + codigoAutorizacion + mensaje`
2. **Payment link**: `identificadorEnlaceComercio + idTransaccion + idEnlace + monto`

The SDK verifies it for you with `verifyRedirectHash()` (or `assertRedirectHash()` if you prefer it to throw):

```typescript
import { assertRedirectHash, verifyRedirectHash } from "@wompikit/webhooks";

// In the server handler that receives the redirect:
const result = verifyRedirectHash({
  url: request.url, // or request.nextUrl.searchParams.toString()
  secret: process.env.WOMPI_CLIENT_SECRET!,
  // variant: "api" | "payment_link"  ← auto-detected when omitted
});

if (!result.valid) {
  // result.reason explains the failure; result.expectedHash vs receivedHash
  return new Response("Invalid signature", { status: 400 });
}

const { idTransaccion, monto, esAprobada } = result.params;

// …or with a typed exception (WebhookError with code REDIRECT_INVALID_HASH):
const params = assertRedirectHash({ url: request.url, secret: process.env.WOMPI_CLIENT_SECRET! });
```

The variant is auto-detected: a URL carrying `identificadorEnlaceComercio` or `idEnlace` uses the payment-link order, otherwise the API order. The comparison is timing-safe and case-insensitive, and absent parameters are skipped in the concatenation (same as the official C# sample).

:::danger
If you choose to trust only the redirect URL parameters, validating the `hash` is **mandatory**: without it, a user could flip `esAprobada=false` to `esAprobada=true` and create a false positive. Also check that `esAprobada` is `true` and that `monto` matches before fulfilling the order. **Do not use `esReal` to tell a test transaction apart**: it came back `true` in development mode; check the application's `estaProductivo` instead.
:::

---

## Local Development CLI Testing

```bash
# Simulate a signed webhook against a local endpoint (reads WOMPI_WEBHOOK_SECRET from .env)
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks

# Run a local listener to inspect payloads live
pnpm exec wompikit listen --port 4242
```

In a clone of the monorepo without a generated project, replace `pnpm exec wompikit` with `node packages/cli/dist/index.js`. The secret comes from `--secret`, `WOMPI_WEBHOOK_SECRET` or the `.env` file in the current directory. See [CLI and create-wompikit](/en/guides/cli).

:::note
With `--secret` (or the `WOMPI_WEBHOOK_SECRET` environment variable) the listener **rejects with HTTP 400** any POST that does not include the `wompi_hash` header. With no secret configured it runs in development mode: it accepts the payload without verifying the signature and prints a warning.
:::
