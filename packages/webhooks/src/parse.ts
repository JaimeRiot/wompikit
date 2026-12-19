import type { ParsedWebhookEvent, WompiWebhookPayload } from "@wompikit/types";
import { WebhookError } from "./errors.js";

/**
 * Transforms a verified raw WompiWebhookPayload into a strongly typed
 * discriminated union event suitable for switch/case handling.
 *
 * Result mapping for one-time payments:
 * - `ExitosaAprobada` → `transaction.approved`
 * - `ExitosaDeclinada` → `transaction.declined`
 * - `Pendiente` → `transaction.pending`
 * - `Fallida` (and any unknown/non-standard result) → `transaction.failed`
 *
 * Recurring modules (`EnlacePagoRecurrente` / `Suscripcion`) map approved
 * charges to `recurring.subscription_charged` and every other result to
 * `recurring.subscription_failed`.
 *
 * @throws {WebhookError} with code `WEBHOOK_MALFORMED` when `FechaTransaccion`
 * is missing or not a valid date. The event timestamp is never fabricated:
 * inventing "now" would silently defeat downstream replay/replay-window checks.
 */
export function parseWebhook(payload: WompiWebhookPayload): ParsedWebhookEvent {
  const rawTimestamp = payload?.FechaTransaccion;
  if (typeof rawTimestamp !== "string" || rawTimestamp.trim() === "") {
    throw WebhookError.malformed(
      "Webhook payload is missing FechaTransaccion; refusing to fabricate an event timestamp"
    );
  }

  if (Number.isNaN(new Date(rawTimestamp).getTime())) {
    throw WebhookError.malformed(`Webhook FechaTransaccion is not a valid date: ${rawTimestamp}`);
  }

  const timestamp = rawTimestamp;
  const modulo = payload.ModuloUtilizado;
  const resultado = payload.ResultadoTransaccion;

  // Recurring billing / subscriptions
  if (modulo === "EnlacePagoRecurrente" || modulo === "Suscripcion") {
    if (resultado === "ExitosaAprobada") {
      return {
        type: "recurring.subscription_charged",
        data: payload,
        timestamp,
      };
    }
    return {
      type: "recurring.subscription_failed",
      data: payload,
      timestamp,
    };
  }

  // Regular one-time purchases and payment links
  if (resultado === "ExitosaAprobada") {
    return {
      type: "transaction.approved",
      data: payload,
      timestamp,
    };
  }

  if (resultado === "ExitosaDeclinada") {
    return {
      type: "transaction.declined",
      data: payload,
      timestamp,
    };
  }

  if (resultado === "Pendiente") {
    return {
      type: "transaction.pending",
      data: payload,
      timestamp,
    };
  }

  // "Fallida" and any non-standard result must not be reported as pending:
  // pending would suggest the transaction may still settle, while these
  // payloads describe a terminal failure.
  return {
    type: "transaction.failed",
    data: payload,
    timestamp,
  };
}
