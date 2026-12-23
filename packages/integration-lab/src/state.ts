import type { ActiveScenario } from "./contracts.js";

export type TransactionState = "created" | "pending" | "approved" | "declined" | "expired";

export type LabResultado = "ExitosaAprobada" | "ExitosaDeclinada" | "Fallida" | "Pendiente";

export type LabWebhookMode =
  "normal" | "duplicate" | "delayed" | "invalid_signature" | "lost" | "out_of_order";

export interface TransactionTransition {
  from: TransactionState | null;
  to: TransactionState;
  at: string;
  reason: string;
}

export interface LabTransaction {
  id: string;
  idEnlace: number | null;
  idExterno: string | null;
  amountCents: number;
  currency: "USD";
  state: TransactionState;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  formaPago: "PagoNormal";
  customer: { nombre: string; email: string };
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  webhookUrl: string | null;
  webhookMode: LabWebhookMode;
  webhookDelayMs: number;
  idIntentoPago: string;
  history: TransactionTransition[];
  syntheticSeed: boolean;
}

export interface LabPaymentLinkConfig {
  urlWebhook: string | null;
  urlRedirect: string | null;
  urlRetorno: string | null;
  emailsNotificacion: string | null;
  notificarTransaccionCliente: boolean | null;
}

export interface LabPaymentLink {
  idEnlace: number;
  idAplicativo: string | null;
  identificadorEnlaceComercio: string | null;
  nombreProducto: string;
  montoCents: number | null;
  activo: boolean;
  createdAt: string;
  configuracion: LabPaymentLinkConfig;
  datosAdicionales: Record<string, string> | null;
  cantidadPagosExitosos: number;
  cantidadIntentoPagoFallidos: number;
  transacciones: string[];
  webhookMode: LabWebhookMode;
  webhookDelayMs: number;
}

export interface LabRequestRecord {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  correlationId: string;
  body: unknown;
}

export type WebhookDeliveryStatus = "pending" | "delivered" | "failed" | "blocked" | "dropped";

export interface WebhookDelivery {
  id: string;
  transactionId: string;
  url: string;
  status: WebhookDeliveryStatus;
  attempts: number;
  responseStatus: number | null;
  error: string | null;
  synthetic: boolean;
  signatureValid: boolean;
  result: LabResultado;
  createdAt: string;
  deliveredAt: string | null;
}

export interface LabTokenRecord {
  token: string;
  expiresAtMs: number;
  clientId: string;
}

/**
 * Serializable snapshot of the whole lab state. Used for the in-memory store
 * and for the optional SQLite snapshot persistence.
 */
export interface LabStateData {
  links: LabPaymentLink[];
  transactions: LabTransaction[];
  requests: LabRequestRecord[];
  webhooks: WebhookDelivery[];
  tokens: LabTokenRecord[];
  activeScenario: ActiveScenario | null;
  seed: number;
  rngState: number;
  clockMs: number;
  recordCounter: number;
}

export interface StatePersistence {
  load(): LabStateData | null;
  save(data: LabStateData): void;
  close(): void;
}

export function createInitialState(seed: number, clockMs: number): LabStateData {
  return {
    links: [],
    transactions: [],
    requests: [],
    webhooks: [],
    tokens: [],
    activeScenario: null,
    seed,
    rngState: seed >>> 0,
    clockMs,
    recordCounter: 0,
  };
}
