---

title: Quickstart
description: Create your first payment link and receive the payment notification with WompiKit.
---

In this guide, we will generate a Payment Link using Wompi El Salvador and receive payment notifications via webhooks.

:::note
The packages are not published on npm yet. To run this guide from the repository, follow [Installation](/en/getting-started/installation) first and create a project with `create-wompikit --local` (see [CLI and create-wompikit](/en/guides/cli)).
:::

## 1. Initialize the Wompi Client

Import `WompiClient` from `@wompikit/core`:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv", // Optional, defaults to "sv"
});
```

The client automatically manages OAuth2 authentication, token caching via Single-Flight Mutex, and exponential backoff retries.

---

## 2. Create a Payment Link

To charge a customer, generate a payment link:

```typescript
async function createCheckout() {
  const link = await wompi.paymentLinks.create({
    nombreProducto: "WompiKit Premium Membership",
    monto: 25.5, // USD (the API works in dollars, not cents)
    identificadorEnlaceComercio: "ORD-2026-0001",
    infoProducto: { descripcionProducto: "1 month unlimited access" },
    configuracion: { urlRedirect: "https://mystore.com/checkout/success" },
  });

  console.log("Customer Checkout URL:", link.urlEnlace);
  return link;
}
```

Send the resulting URL (`link.urlEnlace`) to your customer via WhatsApp, email, or redirect them from your web application.

---

## 3. Receive the Payment Notification (Webhook)

When your customer completes payment, Wompi sends an HTTP POST notification with a cryptographic signature in the `wompi_hash` header.

### Next.js App Router (`app/api/webhooks/route.ts`)

```typescript
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("wompi_hash") || "";

  try {
    // 1. Verify authenticity and prevent replay attacks
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
      tolerance: 300,
    });

    // 2. Parse into a strongly-typed discriminated union
    const event = parseWebhook(payload);

    if (event.type === "transaction.approved") {
      console.log("Payment approved for $", event.data.Monto, "ID:", event.data.IdTransaccion);
      // Provision the product in your database
    }

    return Response.json({ received: true });
  } catch (error) {
    return Response.json({ error: "Invalid or expired signature" }, { status: 400 });
  }
}
```

:::caution
Wompi **only sends webhooks for successful transactions**: you will not receive notifications for declined or pending payments, refunds, or disputes. See [Wompi SV API Limitations](/en/guides/limitations#7-webhooks-successful-transactions-only).
:::

---

## 4. Test in Development

Wompi has no _sandbox_: test mode is enabled per business in the Wompi panel. To tell whether the business is in development mode, use `estaProductivo` from `business.get()` (`false` = development mode); do **not** rely on `esReal`, which came back `true` even in development mode (verified against the live API). To simulate a decline, send CVV `111` on a normal payment (it does not apply to 3DS or to tokenized charges).

To test your webhook endpoint locally, use the WompiKit CLI:

```bash
# In a project generated with create-wompikit: reads WOMPI_WEBHOOK_SECRET from .env
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks

# From a clone of the monorepo
node packages/cli/dist/index.js test webhook \
  --target http://localhost:3000/api/webhooks \
  --secret tu_webhook_secret
```

The command signs the event with the given secret; if there is no `--secret` and no `WOMPI_WEBHOOK_SECRET` in the environment or `.env`, it fails with a clear message.

Your Wompi integration is now up and running and protected against spoofing. Review [Wompi SV API Limitations](/en/guides/limitations) before designing features such as refunds or subscriptions.
