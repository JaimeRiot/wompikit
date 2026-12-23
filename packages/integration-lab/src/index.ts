/**
 * @wompikit/integration-lab
 *
 * Experimental local stateful emulator for Wompi El Salvador. It provides a
 * deterministic OAuth + REST server, signed test webhooks, controllable
 * scenarios and a test kit so integration tests can run offline without real
 * credentials.
 *
 * Simulation only: no real money moves, no real Wompi API is contacted and
 * real credentials are rejected.
 */

export * from "./contracts.js";
export * from "./emulator.js";
export * from "./money.js";
export type {
  LabPaymentLink,
  LabPaymentLinkConfig,
  LabRequestRecord,
  LabResultado,
  LabTokenRecord,
  LabTransaction,
  LabWebhookMode,
  TransactionState,
  TransactionTransition,
  WebhookDelivery,
  WebhookDeliveryStatus,
} from "./state.js";
export * from "./testkit.js";
