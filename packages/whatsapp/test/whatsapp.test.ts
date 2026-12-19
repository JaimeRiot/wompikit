import type { ParsedWebhookEvent } from "@wompikit/webhooks";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  WhatsAppClient,
  buildPaymentReceiptTemplate,
  buildSubscriptionAlertTemplate,
  createWhatsAppWebhookBridge,
  isValidCentralAmericanPhone,
  normalizeCentralAmericanPhone,
} from "../src/index.js";

describe("@wompikit/whatsapp", () => {
  describe("Phone Normalization for Central America", () => {
    it("normalizes local 8-digit El Salvador numbers to +503", () => {
      expect(normalizeCentralAmericanPhone("7123-4567")).toBe("+50371234567");
      expect(normalizeCentralAmericanPhone("71234567")).toBe("+50371234567");
      expect(normalizeCentralAmericanPhone("+503 7123 4567")).toBe("+50371234567");
      expect(normalizeCentralAmericanPhone("0050371234567")).toBe("+50371234567");
    });

    it("normalizes Guatemala (+502) and Panamá (+507) numbers", () => {
      expect(normalizeCentralAmericanPhone("+502 5555 1234")).toBe("+50255551234");
      expect(normalizeCentralAmericanPhone("5555-1234", "502")).toBe("+50255551234");
      expect(normalizeCentralAmericanPhone("+507 6123 4567")).toBe("+50761234567");
    });

    it("validates valid and invalid phone numbers", () => {
      expect(isValidCentralAmericanPhone("78901234")).toBe(true);
      expect(isValidCentralAmericanPhone("+50378901234")).toBe(true);
      expect(isValidCentralAmericanPhone("123")).toBe(false);
      expect(isValidCentralAmericanPhone("abc")).toBe(false);
    });
  });

  describe("Template Builders", () => {
    it("builds a valid Meta Cloud API payment receipt template payload", () => {
      const template = buildPaymentReceiptTemplate({
        transactionId: "wtx_sv_99182",
        amount: 125.5,
        currency: "USD",
        customerName: "Rodrigo Sanchez",
        productName: "Licencia Cloud",
        receiptUrl: "https://comprobante.wompikit.dev/rec_123",
      });

      expect(template.name).toBe("wompi_payment_receipt");
      expect(template.language.code).toBe("es");
      expect(template.components).toHaveLength(2); // body + url button
      expect(template.components[0]?.parameters[0]?.text).toBe("Rodrigo Sanchez");
      expect(template.components[0]?.parameters[2]?.text).toBe("USD 125.50");
      expect(template.components[1]?.parameters[0]?.text).toBe(
        "https://comprobante.wompikit.dev/rec_123"
      );
    });

    it("builds a subscription renewal alert template", () => {
      const template = buildSubscriptionAlertTemplate({
        subscriptionId: "sub_10928",
        customerName: "Elena Morales",
        planName: "Pro Business",
        amount: "99.00",
        currency: "USD",
        status: "renewed",
        portalUrl: "https://cloud.wompikit.dev/portal/sub_10928",
      });

      expect(template.name).toBe("wompi_subscription_status");
      expect(template.components[0]?.parameters[2]?.text).toBe("renovada con éxito");
    });
  });

  describe("WhatsAppClient API Calls", () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it("sends text message via fetch to Meta Graph API", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          messaging_product: "whatsapp",
          contacts: [{ input: "50371234567", wa_id: "50371234567" }],
          messages: [{ id: "wamid.HBgLNT..." }],
        }),
      });
      vi.stubGlobal("fetch", mockFetch);

      const client = new WhatsAppClient({
        accessToken: "EAAB...",
        phoneNumberId: "1092837465",
      });

      const res = await client.sendTextMessage("7123-4567", "Hola, tu pago ha sido recibido!");
      expect(res.success).toBe(true);
      expect(res.messageId).toBe("wamid.HBgLNT...");
      expect(mockFetch).toHaveBeenCalledTimes(1);

      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toBe("https://graph.facebook.com/v20.0/1092837465/messages");
      expect(options.method).toBe("POST");
      expect(JSON.parse(options.body)).toMatchObject({
        messaging_product: "whatsapp",
        to: "50371234567",
        type: "text",
      });
    });

    it("handles Meta API error response gracefully", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status: 400,
          json: async () => ({
            error: {
              message: "(#100) Invalid parameter: recipient phone number",
              type: "OAuthException",
              code: 100,
            },
          }),
        })
      );

      const client = new WhatsAppClient({
        accessToken: "EAAB...",
        phoneNumberId: "1092837465",
      });

      const res = await client.sendTextMessage("7123-4567", "Prueba");
      expect(res.success).toBe(false);
      expect(res.error).toContain("Invalid parameter");
      expect(res.status).toBe(400);
    });
  });

  describe("Webhook Bridge Integration", () => {
    it("extracts phone and triggers receipt dispatch on pago.completado event", async () => {
      const client = new WhatsAppClient({
        accessToken: "EAAB...",
        phoneNumberId: "1092837465",
      });

      const spy = vi.spyOn(client, "sendPaymentReceipt").mockResolvedValue({
        success: true,
        messageId: "wamid.123",
      });

      const bridge = createWhatsAppWebhookBridge({ client });

      const mockEvent: ParsedWebhookEvent = {
        type: "transaction.approved",
        timestamp: new Date().toISOString(),
        data: {
          IdTransaccion: "tx_1234",
          Cantidad: 50.0,
          nombreProducto: "Curso Online",
          cliente: {
            nombre: "Juan Perez",
            telefono: "+50377778888",
          },
        } as unknown as import("@wompikit/types").WompiWebhookPayload,
      };

      const result = await bridge(mockEvent);
      expect(result?.success).toBe(true);
      expect(spy).toHaveBeenCalledWith(
        "+50377778888",
        expect.objectContaining({
          transactionId: "tx_1234",
          customerName: "Juan Perez",
          productName: "Curso Online",
        }),
        undefined
      );
    });
  });
});
