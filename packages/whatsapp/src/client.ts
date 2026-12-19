import { normalizeCentralAmericanPhone } from "./phone.js";
import { buildPaymentReceiptTemplate, buildSubscriptionAlertTemplate } from "./templates.js";
import type {
  PaymentReceiptData,
  SubscriptionAlertData,
  WhatsAppConfig,
  WhatsAppSendResult,
} from "./types.js";

export class WhatsAppClient {
  private accessToken: string;
  private phoneNumberId: string;
  private apiVersion: string;
  private timeoutMs: number;
  private baseUrl: string;

  constructor(config: WhatsAppConfig) {
    if (!config.accessToken) throw new Error("WhatsApp access token is required");
    if (!config.phoneNumberId) throw new Error("WhatsApp phone number ID is required");

    this.accessToken = config.accessToken;
    this.phoneNumberId = config.phoneNumberId;
    this.apiVersion = config.apiVersion ?? "v20.0";
    this.timeoutMs = config.timeoutMs ?? 15000;
    this.baseUrl = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
  }

  public async sendTextMessage(to: string, body: string): Promise<WhatsAppSendResult> {
    const normalizedPhone = normalizeCentralAmericanPhone(to);
    if (!normalizedPhone) {
      return {
        success: false,
        error: `Invalid phone number format: "${to}"`,
      };
    }

    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: normalizedPhone.replace(/^\+/, ""),
      type: "text",
      text: {
        preview_url: false,
        body,
      },
    };

    return this.postMessage(payload);
  }

  public async sendTemplate(
    to: string,
    template: {
      name: string;
      language: { code: string };
      components?: unknown[];
    }
  ): Promise<WhatsAppSendResult> {
    const normalizedPhone = normalizeCentralAmericanPhone(to);
    if (!normalizedPhone) {
      return {
        success: false,
        error: `Invalid phone number format: "${to}"`,
      };
    }

    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: normalizedPhone.replace(/^\+/, ""),
      type: "template",
      template,
    };

    return this.postMessage(payload);
  }

  public async sendPaymentReceipt(
    to: string,
    data: PaymentReceiptData,
    templateName = "wompi_payment_receipt"
  ): Promise<WhatsAppSendResult> {
    const template = buildPaymentReceiptTemplate(data, templateName);
    return this.sendTemplate(to, template);
  }

  public async sendSubscriptionAlert(
    to: string,
    data: SubscriptionAlertData,
    templateName = "wompi_subscription_status"
  ): Promise<WhatsAppSendResult> {
    const template = buildSubscriptionAlertTemplate(data, templateName);
    return this.sendTemplate(to, template);
  }

  private async postMessage(payload: unknown): Promise<WhatsAppSendResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(this.baseUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

      if (!res.ok) {
        const errorObj = json.error as Record<string, unknown> | undefined;
        const errorMessage =
          typeof errorObj?.message === "string"
            ? errorObj.message
            : `WhatsApp API error (status ${res.status})`;

        return {
          success: false,
          status: res.status,
          error: errorMessage,
        };
      }

      const messages = json.messages as Array<Record<string, unknown>> | undefined;
      const contacts = json.contacts as Array<Record<string, unknown>> | undefined;

      return {
        success: true,
        status: res.status,
        messageId: messages?.[0]?.id as string | undefined,
        recipientId: contacts?.[0]?.wa_id as string | undefined,
      };
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      return {
        success: false,
        error: isAbort ? "WhatsApp API request timed out" : (err as Error).message,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
