/**
 * Types for Wompi's notification webhook payload and parsed events.
 *
 * Wompi's webhook payload is not part of the public OpenAPI document, so the
 * nested objects mirror the raw PascalCase payload Wompi sends (see
 * `docs.wompi.sv`). Event classification lives in `@wompikit/webhooks`.
 */

import type { FormaPago } from "./transactions.js";

/**
 * `Aplicativo` object of a raw webhook payload.
 */
export interface WompiWebhookAplicativo {
  Id: string | null;
  Nombre: string | null;
  Url: string | null;
}

/**
 * `EnlacePago` object of a raw webhook payload. It is `null` when the payment
 * did not originate from a payment link.
 */
export interface WompiWebhookPaymentLink {
  Id: number;
  IdentificadorEnlaceComercio: string | null;
  NombreProducto: string | null;
}

/**
 * `cliente` object of a raw webhook payload.
 */
export interface WompiWebhookCustomer {
  Nombre: string | null;
  Email: string | null;
}

/**
 * Raw webhook payload received from Wompi's notification webhook.
 */
export interface WompiWebhookPayload {
  IdCuenta: string;
  FechaTransaccion: string;
  Monto: number;
  ModuloUtilizado: string;
  FormaPagoUtilizada: FormaPago;
  IdTransaccion: string;
  ResultadoTransaccion: string;
  CodigoAutorizacion: string | null;
  IdIntentoPago: string;
  Cantidad: number;
  EsProductiva: boolean;
  Aplicativo: WompiWebhookAplicativo;
  EnlacePago: WompiWebhookPaymentLink | null;
  cliente: WompiWebhookCustomer;
}

/**
 * Strongly typed discriminated union for parsed webhook events.
 *
 * Wompi only notifies successful transactions, so `payment_link.*` and
 * `recurring.subscription_created` / `recurring.subscription_cancelled` are
 * never emitted in practice; they are kept for defensive handling.
 *
 * `transaction.failed` covers terminal failures such as `Fallida` as well as
 * any non-standard result that is neither approved, declined nor pending.
 */
export type ParsedWebhookEvent =
  | {
      type: "transaction.approved";
      data: WompiWebhookPayload;
      timestamp: string;
    }
  | {
      type: "transaction.declined";
      data: WompiWebhookPayload;
      timestamp: string;
    }
  | {
      type: "transaction.failed";
      data: WompiWebhookPayload;
      timestamp: string;
    }
  | {
      type: "transaction.pending";
      data: WompiWebhookPayload;
      timestamp: string;
    }
  | {
      type: "payment_link.created";
      data: WompiWebhookPaymentLink;
      timestamp: string;
    }
  | {
      type: "payment_link.activated";
      data: { idEnlace: string };
      timestamp: string;
    }
  | {
      type: "payment_link.deactivated";
      data: { idEnlace: string };
      timestamp: string;
    }
  | {
      type: "recurring.subscription_created";
      data: WompiWebhookPaymentLink;
      timestamp: string;
    }
  | {
      type: "recurring.subscription_charged";
      data: WompiWebhookPayload;
      timestamp: string;
    }
  | {
      type: "recurring.subscription_failed";
      data: WompiWebhookPayload;
      timestamp: string;
    }
  | {
      type: "recurring.subscription_cancelled";
      data: { idSuscripcion: string; idEnlace: string };
      timestamp: string;
    };
