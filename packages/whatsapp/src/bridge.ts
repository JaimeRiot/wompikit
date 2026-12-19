import type { ParsedWebhookEvent } from "@wompikit/webhooks";
import type { WhatsAppClient } from "./client.js";
import type { PaymentReceiptData, WhatsAppSendResult } from "./types.js";

export interface WebhookBridgeOptions {
  client: WhatsAppClient;
  /**
   * Custom function to extract the buyer's phone number from the transaction or metadata.
   * If omitted, attempts to read from cliente.telefono or metadata.phone.
   */
  getRecipientPhone?: (event: ParsedWebhookEvent) => string | undefined;
  templateName?: string;
}

export function createWhatsAppWebhookBridge(options: WebhookBridgeOptions) {
  const { client, getRecipientPhone, templateName } = options;

  return async (event: ParsedWebhookEvent): Promise<WhatsAppSendResult | null> => {
    // Only process successful payment events
    if (event.type !== "transaction.approved" && event.type !== "recurring.subscription_charged") {
      return null;
    }

    const payload = event.data as unknown as Record<string, unknown>;
    const cliente = (payload.cliente as Record<string, unknown>) || {};
    const metadata = (payload.metadata as Record<string, unknown>) || {};

    const rawPhone =
      (getRecipientPhone ? getRecipientPhone(event) : undefined) ||
      (cliente.telefono as string | undefined) ||
      (metadata.phone as string | undefined) ||
      (metadata.telefono as string | undefined);

    if (!rawPhone) {
      return {
        success: false,
        error: "No phone number found in webhook transaction payload",
      };
    }

    const receiptData: PaymentReceiptData = {
      transactionId:
        (payload.IdTransaccion as string) ||
        (payload.idTransaccion as string) ||
        (payload.id as string) ||
        "tx_wompi",
      amount: (payload.Cantidad as number | string) || (payload.monto as number | string) || "0.00",
      currency: (payload.moneda as string) || "USD",
      customerName: (cliente.nombre as string) || (cliente.Nombre as string) || "Estimado Cliente",
      productName:
        (payload.nombreProducto as string) ||
        (payload.descripcion as string) ||
        ((payload.EnlacePago as Record<string, unknown>)?.NombreProducto as string) ||
        ((payload.EnlacePago as Record<string, unknown>)?.nombreProducto as string) ||
        "Pago Wompi",
      date: new Date(event.timestamp).toLocaleString("es-SV"),
    };

    return client.sendPaymentReceipt(rawPhone, receiptData, templateName);
  };
}
