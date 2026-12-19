import type { PaymentReceiptData, SubscriptionAlertData, TemplateComponent } from "./types.js";

export function buildPaymentReceiptTemplate(
  data: PaymentReceiptData,
  templateName = "wompi_payment_receipt",
  languageCode = "es"
): {
  name: string;
  language: { code: string };
  components: TemplateComponent[];
} {
  const formattedAmount = typeof data.amount === "number" ? data.amount.toFixed(2) : data.amount;

  const components: TemplateComponent[] = [
    {
      type: "body",
      parameters: [
        { type: "text", text: data.customerName },
        { type: "text", text: data.productName },
        { type: "text", text: `${data.currency} ${formattedAmount}` },
        { type: "text", text: data.transactionId },
      ],
    },
  ];

  if (data.receiptUrl) {
    components.push({
      type: "button",
      sub_type: "url",
      index: 0,
      parameters: [
        {
          type: "text",
          text: data.receiptUrl,
        },
      ],
    });
  }

  return {
    name: templateName,
    language: { code: languageCode },
    components,
  };
}

export function buildSubscriptionAlertTemplate(
  data: SubscriptionAlertData,
  templateName = "wompi_subscription_status",
  languageCode = "es"
): {
  name: string;
  language: { code: string };
  components: TemplateComponent[];
} {
  const formattedAmount = typeof data.amount === "number" ? data.amount.toFixed(2) : data.amount;

  const statusMap: Record<string, string> = {
    renewed: "renovada con éxito",
    failed: "con intento de cobro fallido",
    canceled: "cancelada",
  };

  const statusText = statusMap[data.status] ?? data.status;

  const components: TemplateComponent[] = [
    {
      type: "body",
      parameters: [
        { type: "text", text: data.customerName },
        { type: "text", text: data.planName },
        { type: "text", text: statusText },
        { type: "text", text: `${data.currency} ${formattedAmount}` },
      ],
    },
  ];

  if (data.portalUrl) {
    components.push({
      type: "button",
      sub_type: "url",
      index: 0,
      parameters: [
        {
          type: "text",
          text: data.portalUrl,
        },
      ],
    });
  }

  return {
    name: templateName,
    language: { code: languageCode },
    components,
  };
}
