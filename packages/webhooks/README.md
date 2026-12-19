# @wompikit/webhooks

Cryptographic signature verification, replay protection, and strongly-typed event parsing for Wompi Central America webhooks.

## Features

- 🔒 **Timing-Safe HMAC Verification**: Uses `crypto.timingSafeEqual` to eliminate timing attacks.
- ⏱️ **Replay Attack Protection**: Enforces timestamp tolerance windows (default 300s).
- 📦 **Discriminated Union Events**: Strongly typed parsing into `transaction.approved`, `recurring.charged`, etc.
- 🚀 **Next.js & Express Ready**: Zero core dependencies; lightweight and standalone.

## Quick Start (Next.js 14 App Router)

```typescript
// app/api/wompi-webhook/route.ts
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("wompi_hash") ?? "";

  try {
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
    });

    const event = parseWebhook(payload);

    switch (event.type) {
      case "transaction.approved":
        console.log("Cobro aprobado:", event.data.IdTransaccion, event.data.Monto);
        // Despachar orden en base de datos
        break;
      case "transaction.declined":
        console.warn("Cobro declinado:", event.data.IdTransaccion);
        break;
    }

    return Response.json({ received: true });
  } catch (err) {
    return Response.json({ error: "Invalid webhook" }, { status: 400 });
  }
}
```

## License

MIT
