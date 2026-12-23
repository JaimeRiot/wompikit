import { z } from "zod";

/**
 * Integration Lab SV — contract metadata, fidelity labels and scenario catalog.
 *
 * This package emulates Wompi El Salvador locally for deterministic tests. It
 * never contacts Wompi, never handles real money and never accepts real
 * credentials. Every endpoint is labelled with its fidelity level so consumers
 * know what is verified against the public API and what is synthetic.
 */

export const LAB_PROVIDER = "wompi-sv" as const;
export type LabProvider = typeof LAB_PROVIDER;

export const LAB_CONTRACT_VERSION = "1.0.0";
export const LAB_CONTRACT_VERIFIED_AT = "2026-12-22";

/**
 * Fidelity of an emulated endpoint:
 * - `verified`: mirrors behavior confirmed against Wompi's public contract.
 * - `spec-based`: built from the documented DTO/spec, not verified live.
 * - `approximate`: simplified representation of the real behavior.
 * - `synthetic`: exists only in the lab (OAuth demo credentials, checkout page).
 */
export type ContractFidelity = "verified" | "spec-based" | "approximate" | "synthetic";

export interface LabEndpointContract {
  method: "GET" | "POST" | "PUT";
  path: string;
  fidelity: ContractFidelity;
  notes: string;
}

export const LAB_ENDPOINTS: LabEndpointContract[] = [
  {
    method: "POST",
    path: "/connect/token",
    fidelity: "synthetic",
    notes:
      "OAuth2 client_credentials emulated with demo_client_id / demo_secret. Real credentials are rejected and never forwarded to Wompi.",
  },
  {
    method: "POST",
    path: "/EnlacePago",
    fidelity: "spec-based",
    notes:
      "Accepts CrearEnlaceDto fields (monto in USD). Returns CreatePaymentLinkOutput with estaProductivo=false and local checkout URLs.",
  },
  {
    method: "GET",
    path: "/EnlacePago/{id}",
    fidelity: "spec-based",
    notes:
      "Returns PaymentLinkOutput with stored state, amount in USD and simulated transactions. 404 for unknown ids.",
  },
  {
    method: "GET",
    path: "/EnlacePago",
    fidelity: "approximate",
    notes: "Basic paged listing with Ids, Activo and Nombre filters.",
  },
  {
    method: "POST",
    path: "/TransaccionCompra",
    fidelity: "spec-based",
    notes:
      "Creates a simulated transaction. Card fields are accepted but never stored or logged. Amounts are stored in cents and serialized in USD.",
  },
  {
    method: "GET",
    path: "/TransaccionCompra/{id}",
    fidelity: "spec-based",
    notes:
      "Returns TransactionDetail for the simulated transaction, including resultadoTransaccion and esAprobada.",
  },
  {
    method: "GET",
    path: "/TransaccionCompra",
    fidelity: "approximate",
    notes: "Basic paged listing with resultadoTransaccion and emailCliente filters.",
  },
  {
    method: "POST",
    path: "/webhooks (outbound)",
    fidelity: "synthetic",
    notes:
      "Signed test webhook with wompi_hash (HMAC-SHA256 over the raw body). Automatic delivery only for approved payments; declined/pending deliveries are explicit synthetic tools.",
  },
];

export const SCENARIO_NAMES = [
  "approved",
  "declined",
  "auth_401",
  "validation_400",
  "provider_500",
  "rate_limit_429",
  "timeout_before_commit",
  "timeout_after_commit",
  "duplicate_webhook",
  "delayed_webhook",
  "invalid_signature",
  "lost_webhook",
  "out_of_order_webhook",
] as const;

export type ScenarioName = (typeof SCENARIO_NAMES)[number];

export type ScenarioCategory = "outcome" | "auth" | "error" | "timeout" | "webhook";

export interface ScenarioCatalogEntry {
  name: ScenarioName;
  category: ScenarioCategory;
  description: string;
  defaultWhen: {
    method?: string | undefined;
    path?: string | undefined;
  };
}

export const SCENARIO_CATALOG: Record<ScenarioName, ScenarioCatalogEntry> = {
  approved: {
    name: "approved",
    category: "outcome",
    description:
      "The next transaction is approved and triggers a signed webhook when a destination exists.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  declined: {
    name: "declined",
    category: "outcome",
    description: "The next transaction is declined. No automatic approval webhook is emitted.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  auth_401: {
    name: "auth_401",
    category: "auth",
    description: "The next OAuth token request fails with HTTP 401 invalid_client.",
    defaultWhen: { method: "POST", path: "/connect/token" },
  },
  validation_400: {
    name: "validation_400",
    category: "error",
    description: "The next matching request fails with HTTP 400 validation error.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  provider_500: {
    name: "provider_500",
    category: "error",
    description: "The next matching request fails with HTTP 500 provider error.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  rate_limit_429: {
    name: "rate_limit_429",
    category: "error",
    description: "The next matching request fails with HTTP 429 and a Retry-After header.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  timeout_before_commit: {
    name: "timeout_before_commit",
    category: "timeout",
    description: "Delays the response and fails with 504 without committing any state.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  timeout_after_commit: {
    name: "timeout_after_commit",
    category: "timeout",
    description:
      "Commits the operation first, then delays the response so clients time out while the operation persists.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  duplicate_webhook: {
    name: "duplicate_webhook",
    category: "webhook",
    description: "The approved transaction delivers the same signed webhook twice.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  delayed_webhook: {
    name: "delayed_webhook",
    category: "webhook",
    description: "The approved transaction delivers its webhook after params.delayMs.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  invalid_signature: {
    name: "invalid_signature",
    category: "webhook",
    description: "The approved transaction delivers a webhook signed with an invalid secret.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  lost_webhook: {
    name: "lost_webhook",
    category: "webhook",
    description:
      "The approved transaction records the webhook as dropped and sends nothing to the receiver.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
  out_of_order_webhook: {
    name: "out_of_order_webhook",
    category: "webhook",
    description:
      "The approved transaction delivers its signed approval first, then a stale synthetic Pendiente event afterwards.",
    defaultWhen: { method: "POST", path: "/TransaccionCompra" },
  },
};

export const WEBHOOK_MODIFIER_SCENARIOS: readonly ScenarioName[] = [
  "duplicate_webhook",
  "delayed_webhook",
  "invalid_signature",
  "lost_webhook",
  "out_of_order_webhook",
];

export const scenarioInputSchema = z.object({
  provider: z.literal(LAB_PROVIDER).optional(),
  scenario: z.enum(SCENARIO_NAMES),
  when: z
    .object({
      method: z.string().min(1).optional(),
      path: z.string().min(1).optional(),
    })
    .optional(),
  params: z
    .object({
      delayMs: z.number().int().min(0).max(120_000).optional(),
      expiresIn: z.number().int().min(1).max(86_400).optional(),
      retryAfterSeconds: z.number().int().min(0).max(3_600).optional(),
    })
    .optional(),
  seed: z.number().int().optional(),
  persistent: z.boolean().optional(),
  remaining: z.number().int().min(1).max(1_000).optional(),
});

export type ScenarioInput = z.infer<typeof scenarioInputSchema>;

export interface ScenarioWhen {
  method?: string | undefined;
  path?: string | undefined;
}

export interface ScenarioParams {
  delayMs?: number | undefined;
  expiresIn?: number | undefined;
  retryAfterSeconds?: number | undefined;
}

export interface ActiveScenario {
  provider: LabProvider;
  scenario: ScenarioName;
  when: ScenarioWhen;
  params: ScenarioParams;
  persistent: boolean;
  remaining: number;
  activatedAt: string;
  seed?: number | undefined;
}
