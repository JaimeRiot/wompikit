export interface WhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
  businessAccountId?: string;
  apiVersion?: string; // default "v20.0"
  timeoutMs?: number; // default 15000
}

export interface PaymentReceiptData {
  transactionId: string;
  amount: string | number; // e.g. "120.00" or 120
  currency: string; // e.g. "USD", "GTQ"
  customerName: string;
  productName: string;
  date?: string;
  receiptUrl?: string;
}

export interface SubscriptionAlertData {
  subscriptionId: string;
  customerName: string;
  planName: string;
  amount: string | number;
  currency: string;
  status: "renewed" | "failed" | "canceled";
  nextBillingDate?: string;
  portalUrl?: string;
}

export interface TemplateParameter {
  type: "text" | "currency" | "date_time" | "image" | "document";
  text?: string;
  currency?: {
    fallback_value: string;
    code: string;
    amount_1000: number;
  };
}

export interface TemplateComponent {
  type: "header" | "body" | "button";
  sub_type?: "url" | "quick_reply";
  index?: number;
  parameters: TemplateParameter[];
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string | undefined;
  recipientId?: string | undefined;
  error?: string | undefined;
  status?: number | undefined;
}
