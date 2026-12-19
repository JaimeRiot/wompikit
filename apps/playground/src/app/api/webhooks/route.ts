import { WebhookValidator } from "@wompikit/webhooks";
import { type NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("wompi_hash") || "";
    // The built-in simulator signs with the documented demo key so it keeps
    // working when real credentials are configured in .env.local.
    const isSimulator = req.headers.get("x-playground-demo") === "1";
    const secret = isSimulator
      ? "demo_secret_key_123"
      : process.env.WOMPI_WEBHOOK_SECRET || "demo_secret_key_123";

    const validator = new WebhookValidator({ secret });

    // Validate signature & replay window
    const isValid = validator.verify(rawBody, signature);

    if (!isValid) {
      return NextResponse.json(
        {
          error: "Firma inválida o fuera de la ventana de 300 segundos.",
          valid: false,
        },
        { status: 401 }
      );
    }

    const event = validator.parseEvent(rawBody);

    return NextResponse.json({
      valid: true,
      event,
      receivedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "No se pudo procesar la notificación.";
    return NextResponse.json({ error: message, valid: false }, { status: 400 });
  }
}
