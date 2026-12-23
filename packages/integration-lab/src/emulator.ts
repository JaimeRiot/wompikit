import { createHmac, randomBytes } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { type Context, Hono, type Next } from "hono";
import { z } from "zod";
import { VirtualClock } from "./clock.js";
import {
  type ActiveScenario,
  LAB_CONTRACT_VERIFIED_AT,
  LAB_CONTRACT_VERSION,
  LAB_PROVIDER,
  SCENARIO_CATALOG,
  type ScenarioInput,
  type ScenarioName,
  scenarioInputSchema,
  WEBHOOK_MODIFIER_SCENARIOS,
} from "./contracts.js";
import { fromCents, MoneyValidationError, toCents } from "./money.js";
import { createSqlitePersistence } from "./persistence.js";
import { redactSensitive } from "./redact.js";
import { createRng, type DeterministicRng } from "./rng.js";
import {
  createInitialState,
  type LabPaymentLink,
  type LabRequestRecord,
  type LabResultado,
  type LabStateData,
  type LabTransaction,
  type LabWebhookMode,
  type StatePersistence,
  type TransactionState,
  type WebhookDelivery,
} from "./state.js";

export const LAB_DEMO_CLIENT_ID = "demo_client_id";
export const LAB_DEMO_CLIENT_SECRET = "demo_secret";
export const LAB_DEFAULT_WEBHOOK_SECRET = "lab_webhook_secret_demo";
export const LAB_DEFAULT_REST_PORT = 4010;
export const LAB_DEFAULT_AUTH_PORT = 4011;

export interface LabConfig {
  /** REST listener port (default 4010). Use 0 for an ephemeral port. */
  restPort?: number | undefined;
  /** OAuth listener port (default 4011). Use 0 for an ephemeral port. */
  authPort?: number | undefined;
  /** Bind host (default 127.0.0.1). Non-loopback hosts require adminToken. */
  host?: string | undefined;
  /** Admin token required on /_lab/* when set. Mandatory for non-loopback hosts. */
  adminToken?: string | undefined;
  /** Demo OAuth client id (default demo_client_id). */
  clientId?: string | undefined;
  /** Demo OAuth client secret (default demo_secret). */
  clientSecret?: string | undefined;
  /** Secret used to sign lab webhooks (default lab_webhook_secret_demo). */
  webhookSecret?: string | undefined;
  /** Optional default webhook destination for transactions without one. */
  webhookUrl?: string | undefined;
  /** Extra hostnames allowed as webhook destinations (loopback is always allowed). */
  allowedWebhookHosts?: string[] | undefined;
  /** Exact browser origins allowed via CORS; loopback origins are allowed by default on loopback bind. */
  corsOrigins?: string[] | undefined;
  /** Public base URL used in checkout links; defaults to the request origin. */
  publicBaseUrl?: string | undefined;
  /** Fixed initial time (ISO 8601) for reproducible timestamps; defaults to now. */
  initialTime?: string | undefined;
  /** Initial PRNG seed (default 42). */
  seed?: number | undefined;
  /** OAuth token TTL in seconds (default 3600). */
  tokenTtlSeconds?: number | undefined;
  /** Storage backend: memory (default) or sqlite snapshot. */
  store?: "memory" | "sqlite" | undefined;
  /** SQLite file path (required when store is sqlite). */
  dbPath?: string | undefined;
}

interface ResolvedLabConfig {
  restPort: number;
  authPort: number;
  host: string;
  adminToken: string | undefined;
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  webhookUrl: string | undefined;
  allowedWebhookHosts: Set<string>;
  corsOrigins: Set<string>;
  publicBaseUrl: string | undefined;
  initialTime: string | undefined;
  seed: number;
  tokenTtlSeconds: number;
  store: "memory" | "sqlite";
  dbPath: string | undefined;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.toLowerCase());
}

export class InvalidTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTransitionError";
  }
}

export class LabNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LabNotFoundError";
  }
}

const ALLOWED_TRANSITIONS: Record<TransactionState, TransactionState[]> = {
  created: ["pending"],
  pending: ["approved", "declined", "expired"],
  approved: [],
  declined: [],
  expired: [],
};

const linkConfigSchema = z.object({
  urlWebhook: z.string().url().nullish(),
  urlRedirect: z.string().url().nullish(),
  urlRetorno: z.string().url().nullish(),
  emailsNotificacion: z.string().nullish(),
  telefonosNotificacion: z.string().nullish(),
  notificarTransaccionCliente: z.boolean().nullish(),
  esMontoEditable: z.boolean().nullish(),
  esCantidadEditable: z.boolean().nullish(),
  cantidadPorDefecto: z.number().int().nullish(),
  duracionInterfazIntentoMinutos: z.number().int().nullish(),
});

const createLinkSchema = z.object({
  nombreProducto: z.string().min(1).max(500),
  monto: z.number().positive().nullish(),
  identificadorEnlaceComercio: z.string().max(500).nullish(),
  idAplicativo: z.string().nullish(),
  configuracion: linkConfigSchema.nullish(),
  datosAdicionales: z.record(z.string(), z.string()).nullish(),
});

const transactionConfigSchema = z.object({
  urlWebhook: z.string().url().nullish(),
  emailsNotificacion: z.string().nullish(),
  telefonosNotificacion: z.string().nullish(),
  notificarTransaccionCliente: z.boolean().nullish(),
});

const createTransactionSchema = z.object({
  monto: z.number().positive(),
  emailCliente: z.string().email(),
  nombreCliente: z.string().min(1),
  tarjetaCreditoDebido: z
    .object({
      numeroTarjeta: z.string(),
      cvv: z.string(),
      mesVencimiento: z.number(),
      anioVencimiento: z.number(),
    })
    .nullish(),
  formaPago: z.number().int().min(0).max(5).nullish(),
  configuracion: transactionConfigSchema.nullish(),
  datosAdicionales: z.record(z.string(), z.string()).nullish(),
  cantidadCuotas: z.number().int().nullish(),
  idExterno: z.string().max(50).nullish(),
  idGrupoTarjetas: z.string().max(50).nullish(),
});

const advanceSchema = z.object({
  to: z.enum(["pending", "approved", "declined", "expired"]),
  reason: z.string().min(1).max(300).optional(),
});

const clockAdvanceSchema = z.object({
  ms: z.number().int().min(0).max(86_400_000),
});

const seedSchema = z.object({
  count: z.number().int().min(1).max(100).optional(),
  amount: z.number().positive().optional(),
  result: z.enum(["approved", "declined", "pending"]).optional(),
});

const deliverSchema = z.object({
  result: z.enum(["ExitosaAprobada", "ExitosaDeclinada", "Fallida", "Pendiente"]).optional(),
  url: z.string().url().optional(),
  mode: z
    .enum(["normal", "duplicate", "delayed", "invalid_signature", "lost", "out_of_order"])
    .optional(),
});

const resetSchema = z.object({
  seed: z.number().int().optional(),
  initialTime: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), "initialTime must be a valid ISO date")
    .optional(),
});

function resolveConfig(config: LabConfig): ResolvedLabConfig {
  const host = config.host ?? "127.0.0.1";
  if (!isLoopbackHost(host) && !config.adminToken) {
    throw new Error(
      "Integration Lab only binds to loopback by default. Provide adminToken (or LAB_ADMIN_TOKEN) before binding to a non-loopback host."
    );
  }

  const restPort = config.restPort ?? LAB_DEFAULT_REST_PORT;
  const authPort = config.authPort ?? LAB_DEFAULT_AUTH_PORT;
  if (!Number.isInteger(restPort) || restPort < 0 || restPort > 65_535) {
    throw new Error(`Invalid restPort: ${restPort}`);
  }
  if (!Number.isInteger(authPort) || authPort < 0 || authPort > 65_535) {
    throw new Error(`Invalid authPort: ${authPort}`);
  }
  if (restPort !== 0 && restPort === authPort) {
    throw new Error("restPort and authPort must be different");
  }

  if (config.initialTime !== undefined && Number.isNaN(Date.parse(config.initialTime))) {
    throw new Error(`Invalid initialTime: ${config.initialTime}`);
  }

  if (config.store === "sqlite" && !config.dbPath) {
    throw new Error("dbPath is required when store is sqlite");
  }

  const allowedWebhookHosts = new Set<string>();
  for (const hostName of config.allowedWebhookHosts ?? []) {
    const normalized = hostName.trim().toLowerCase();
    if (normalized) allowedWebhookHosts.add(normalized);
  }
  if (config.webhookUrl) {
    try {
      allowedWebhookHosts.add(new URL(config.webhookUrl).hostname.toLowerCase());
    } catch {
      throw new Error(`Invalid webhookUrl: ${config.webhookUrl}`);
    }
  }

  const corsOrigins = new Set<string>();
  for (const origin of config.corsOrigins ?? []) {
    const trimmed = origin.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error(`Invalid corsOrigins entry: ${trimmed}`);
      }
      corsOrigins.add(parsed.origin);
    } catch {
      throw new Error(`Invalid corsOrigins entry: ${trimmed}`);
    }
  }

  return {
    restPort,
    authPort,
    host,
    adminToken: config.adminToken,
    corsOrigins,
    clientId: config.clientId ?? LAB_DEMO_CLIENT_ID,
    clientSecret: config.clientSecret ?? LAB_DEMO_CLIENT_SECRET,
    webhookSecret: config.webhookSecret ?? LAB_DEFAULT_WEBHOOK_SECRET,
    webhookUrl: config.webhookUrl,
    allowedWebhookHosts,
    publicBaseUrl: config.publicBaseUrl,
    initialTime: config.initialTime,
    seed: config.seed ?? 42,
    tokenTtlSeconds: config.tokenTtlSeconds ?? 3600,
    store: config.store ?? "memory",
    dbPath: config.dbPath,
  };
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function zodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`);
}

async function readJson(c: Context): Promise<unknown> {
  try {
    const text = await c.req.text();
    if (!text.trim()) return {};
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function wantsJson(c: Context): boolean {
  if (c.req.query("format") === "json") return true;
  return (c.req.header("accept") ?? "").toLowerCase().includes("application/json");
}

function webhookModeFromScenario(scenario: ActiveScenario | null): LabWebhookMode {
  switch (scenario?.scenario) {
    case "duplicate_webhook":
      return "duplicate";
    case "delayed_webhook":
      return "delayed";
    case "invalid_signature":
      return "invalid_signature";
    case "lost_webhook":
      return "lost";
    case "out_of_order_webhook":
      return "out_of_order";
    default:
      return "normal";
  }
}

export class LabEmulator {
  readonly config: ResolvedLabConfig;
  readonly restApp: Hono;
  readonly authApp: Hono;
  readonly clock: VirtualClock;
  restUrl = "";
  authUrl = "";

  private readonly initialMs: number;
  private rng: DeterministicRng;
  private data: LabStateData;
  private persistence: StatePersistence | null;

  static async create(config: LabConfig = {}): Promise<LabEmulator> {
    const resolved = resolveConfig(config);
    let persistence: StatePersistence | null = null;
    let loaded: LabStateData | null = null;
    if (resolved.store === "sqlite") {
      if (!resolved.dbPath) throw new Error("dbPath is required when store is sqlite");
      persistence = await createSqlitePersistence(resolved.dbPath);
      loaded = persistence.load();
    }
    return new LabEmulator(resolved, persistence, loaded);
  }

  private constructor(
    config: ResolvedLabConfig,
    persistence: StatePersistence | null,
    loaded: LabStateData | null
  ) {
    this.config = config;
    this.persistence = persistence;
    this.initialMs = config.initialTime ? Date.parse(config.initialTime) : Date.now();
    if (Number.isNaN(this.initialMs)) {
      throw new Error(`Invalid initialTime: ${String(config.initialTime)}`);
    }
    this.data = loaded ?? createInitialState(config.seed, this.initialMs);
    this.clock = new VirtualClock(this.data.clockMs);
    this.rng = createRng(this.data.seed);
    this.rng.setState(this.data.rngState);
    this.restApp = new Hono();
    this.authApp = new Hono();
    this.registerMiddleware();
    this.registerAuthRoutes();
    this.registerRestRoutes();
    this.registerAdminRoutes();
    this.registerFallbacks();
  }

  // ---------------------------------------------------------------------------
  // Lifecycle and state helpers
  // ---------------------------------------------------------------------------

  reset(options: { seed?: number | undefined; initialTime?: string | undefined } = {}): void {
    const seed = options.seed ?? this.config.seed;
    const initialMs = options.initialTime ? Date.parse(options.initialTime) : this.initialMs;
    if (Number.isNaN(initialMs)) {
      throw new Error(`Invalid initialTime: ${String(options.initialTime)}`);
    }
    this.data = createInitialState(seed, initialMs);
    this.clock.reset(initialMs);
    this.rng = createRng(seed);
    this.persist();
  }

  closePersistence(): void {
    this.persistence?.close();
    this.persistence = null;
  }

  private persist(): void {
    if (!this.persistence) return;
    this.data.rngState = this.rng.getState();
    this.data.clockMs = this.clock.now();
    this.persistence.save(this.data);
  }

  private nextRecordId(prefix: string): string {
    this.data.recordCounter += 1;
    return `${prefix}-${String(this.data.recordCounter).padStart(4, "0")}`;
  }

  private nextLinkId(): number {
    for (let i = 0; i < 1000; i++) {
      const candidate = this.rng.int(100_000, 999_999);
      if (!this.data.links.some((link) => link.idEnlace === candidate)) {
        return candidate;
      }
    }
    return this.data.links.reduce((max, link) => Math.max(max, link.idEnlace), 99_999) + 1;
  }

  private nextTransactionId(): string {
    for (let i = 0; i < 1000; i++) {
      const candidate = `LAB-TX-${this.rng.hex(8).toUpperCase()}`;
      if (!this.data.transactions.some((tx) => tx.id === candidate)) {
        return candidate;
      }
    }
    return `LAB-TX-${randomBytes(6).toString("hex").toUpperCase()}`;
  }

  findLink(id: number): LabPaymentLink | undefined {
    if (!Number.isInteger(id)) return undefined;
    return this.data.links.find((link) => link.idEnlace === id);
  }

  findTransaction(id: string): LabTransaction | undefined {
    return this.data.transactions.find((tx) => tx.id === id);
  }

  getLinks(): LabPaymentLink[] {
    return this.data.links;
  }

  getTransactions(): LabTransaction[] {
    return this.data.transactions;
  }

  getRequests(): LabRequestRecord[] {
    return this.data.requests;
  }

  getWebhooks(): WebhookDelivery[] {
    return this.data.webhooks;
  }

  getStateSnapshot() {
    return {
      provider: LAB_PROVIDER,
      simulation: true,
      contractVersion: LAB_CONTRACT_VERSION,
      verifiedAt: LAB_CONTRACT_VERIFIED_AT,
      seed: this.data.seed,
      clock: this.clock.nowIso(),
      scenario: this.data.activeScenario,
      counts: {
        links: this.data.links.length,
        transactions: this.data.transactions.length,
        requests: this.data.requests.length,
        webhooks: this.data.webhooks.length,
        tokens: this.data.tokens.length,
      },
    };
  }

  setScenario(input: ScenarioInput): ActiveScenario {
    if (input.seed !== undefined) {
      this.data.seed = input.seed;
      this.rng = createRng(input.seed);
    }
    const catalog = SCENARIO_CATALOG[input.scenario];
    const when = input.when ? { ...input.when } : { ...catalog.defaultWhen };
    const active: ActiveScenario = {
      provider: LAB_PROVIDER,
      scenario: input.scenario,
      when,
      params: input.params ?? {},
      persistent: input.persistent ?? false,
      remaining: input.remaining ?? 1,
      activatedAt: this.clock.nowIso(),
    };
    if (input.seed !== undefined) {
      active.seed = input.seed;
    }
    this.data.activeScenario = active;
    this.persist();
    return active;
  }

  clearScenario(): void {
    this.data.activeScenario = null;
    this.persist();
  }

  private matchesScenario(active: ActiveScenario, method: string, path: string): boolean {
    const upperMethod = method.toUpperCase();
    if (active.when.method && active.when.method.toUpperCase() !== upperMethod) {
      return false;
    }
    if (active.when.path && active.when.path !== path) {
      return false;
    }
    return true;
  }

  private consumeScenario(): void {
    const active = this.data.activeScenario;
    if (!active) return;
    if (active.persistent) return;
    active.remaining -= 1;
    if (active.remaining <= 0) {
      this.data.activeScenario = null;
    }
    this.persist();
  }

  private takeMatchingScenario(
    method: string,
    path: string,
    names: readonly ScenarioName[]
  ): ActiveScenario | null {
    const active = this.data.activeScenario;
    if (!active) return null;
    if (!names.includes(active.scenario)) return null;
    if (!this.matchesScenario(active, method, path)) return null;
    this.consumeScenario();
    return active;
  }

  // ---------------------------------------------------------------------------
  // Middleware
  // ---------------------------------------------------------------------------

  private registerMiddleware(): void {
    for (const app of [this.restApp, this.authApp]) {
      app.use("*", async (c, next) => this.corsMiddleware(c, next));
      app.use("*", async (c, next) => this.loggingMiddleware(c, next));
      app.use("*", async (c, next) => this.scenarioMiddleware(c, next));
    }
    this.restApp.use("*", async (c, next) => this.restAuthMiddleware(c, next));
    this.restApp.use("*", async (c, next) => this.adminAuthMiddleware(c, next));
    this.authApp.use("*", async (c, next) => this.adminAuthMiddleware(c, next));
  }

  /**
   * Only reflects loopback browser origins when bound to loopback, or exact origins
   * explicitly configured via corsOrigins. Never uses a wildcard origin.
   */
  private allowedCorsOrigin(origin: string): string | null {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      return null;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (this.config.corsOrigins.has(parsed.origin)) return parsed.origin;
    if (isLoopbackHost(this.config.host) && isLoopbackHost(parsed.hostname)) {
      return parsed.origin;
    }
    return null;
  }

  private async corsMiddleware(c: Context, next: Next): Promise<Response | undefined> {
    const origin = c.req.header("origin");
    const allowed = origin ? this.allowedCorsOrigin(origin) : null;
    if (allowed) {
      c.header("Access-Control-Allow-Origin", allowed);
      c.header("Vary", "Origin");
      c.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      c.header(
        "Access-Control-Allow-Headers",
        "Content-Type, Accept, Authorization, x-lab-admin-token"
      );
      c.header("Access-Control-Max-Age", "600");
    }
    if (c.req.method.toUpperCase() === "OPTIONS") {
      return c.body(null, 204);
    }
    await next();
    return undefined;
  }

  private async loggingMiddleware(c: Context, next: Next): Promise<void> {
    // Local identification header; never adds non-contract fields to Wompi payloads.
    c.header("x-lab-simulation", "true");
    c.header("x-lab-contract-version", LAB_CONTRACT_VERSION);
    const startedAt = Date.now();
    const timestamp = this.clock.nowIso();
    const path = new URL(c.req.url).pathname;
    const method = c.req.method.toUpperCase();
    const contentType = c.req.header("content-type") ?? "";
    const canHaveBody = method !== "GET" && method !== "HEAD";
    const shouldClone =
      canHaveBody && (contentType.includes("json") || contentType.includes("urlencoded"));
    const clone = shouldClone ? c.req.raw.clone() : null;

    await next();

    let body: unknown = null;
    if (clone) {
      try {
        const raw = await clone.text();
        if (raw) {
          if (contentType.includes("json")) {
            body = redactSensitive(JSON.parse(raw));
          } else {
            const params: Record<string, string> = {};
            for (const [key, value] of new URLSearchParams(raw)) {
              params[key] = value;
            }
            body = redactSensitive(params);
          }
        }
      } catch {
        body = "[unparseable]";
      }
    }

    const record: LabRequestRecord = {
      id: this.nextRecordId("LAB-REQ"),
      timestamp,
      method,
      path,
      status: c.res.status,
      durationMs: Date.now() - startedAt,
      correlationId: c.req.header("x-correlation-id") ?? c.req.header("idempotency-key") ?? "",
      body,
    };
    this.data.requests.push(record);
    if (this.data.requests.length > 500) {
      this.data.requests.splice(0, this.data.requests.length - 500);
    }
    this.persist();
  }

  private async scenarioMiddleware(c: Context, next: Next): Promise<Response | undefined> {
    const active = this.data.activeScenario;
    if (!active) {
      await next();
      return;
    }

    const method = c.req.method.toUpperCase();
    const path = new URL(c.req.url).pathname;
    if (!this.matchesScenario(active, method, path)) {
      await next();
      return;
    }

    switch (active.scenario) {
      case "auth_401": {
        this.consumeScenario();
        if (path === "/connect/token") {
          return c.json(
            {
              error: "invalid_client",
              error_description: "Simulated authentication failure (lab scenario auth_401)",
            },
            401
          );
        }
        return c.json({ message: "Unauthorized (simulated auth_401)" }, 401);
      }
      case "validation_400": {
        this.consumeScenario();
        return c.json(
          {
            message: "Validation error simulated by lab scenario validation_400",
            errors: { monto: ["Simulated validation failure"] },
          },
          400
        );
      }
      case "provider_500": {
        this.consumeScenario();
        return c.json({ message: "Provider error simulated by lab scenario provider_500" }, 500);
      }
      case "rate_limit_429": {
        this.consumeScenario();
        c.header("Retry-After", String(active.params.retryAfterSeconds ?? 1));
        return c.json({ message: "Rate limit simulated by lab scenario rate_limit_429" }, 429);
      }
      case "timeout_before_commit": {
        this.consumeScenario();
        await delay(active.params.delayMs ?? 31_000);
        return c.json({ message: "Simulated timeout before commit" }, 504);
      }
      case "timeout_after_commit": {
        this.consumeScenario();
        await next();
        await delay(active.params.delayMs ?? 31_000);
        return;
      }
      default:
        await next();
        return;
    }
  }

  private async restAuthMiddleware(c: Context, next: Next): Promise<Response | undefined> {
    const path = new URL(c.req.url).pathname;
    if (!path.startsWith("/EnlacePago") && !path.startsWith("/TransaccionCompra")) {
      await next();
      return;
    }
    const header = c.req.header("authorization") ?? "";
    const match = /^Bearer\s+(.+)$/i.exec(header);
    const tokenValue = match?.[1];
    if (!tokenValue) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    const record = this.data.tokens.find((entry) => entry.token === tokenValue);
    if (!record || record.expiresAtMs <= this.clock.now()) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    await next();
    return;
  }

  private async adminAuthMiddleware(c: Context, next: Next): Promise<Response | undefined> {
    const path = new URL(c.req.url).pathname;
    if (!path.startsWith("/_lab")) {
      await next();
      return;
    }
    if (path === "/_lab/health" || path.startsWith("/_lab/checkout")) {
      await next();
      return;
    }
    if (!this.config.adminToken) {
      await next();
      return;
    }
    const provided = c.req.header("x-lab-admin-token") ?? "";
    if (provided !== this.config.adminToken) {
      return c.json({ message: "Admin token required" }, 401);
    }
    await next();
    return;
  }

  // ---------------------------------------------------------------------------
  // OAuth listener
  // ---------------------------------------------------------------------------

  private registerAuthRoutes(): void {
    this.authApp.get("/", (c) =>
      c.json({
        provider: LAB_PROVIDER,
        simulation: true,
        message:
          "Integration Lab SV OAuth emulator. Use POST /connect/token with demo credentials.",
      })
    );

    this.authApp.post("/connect/token", async (c) => {
      const raw = await c.req.text();
      const contentType = c.req.header("content-type") ?? "";
      let params: URLSearchParams;
      if (contentType.includes("application/json")) {
        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          params = new URLSearchParams();
          for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === "string") params.set(key, value);
          }
        } catch {
          return c.json({ error: "invalid_request" }, 400);
        }
      } else {
        params = new URLSearchParams(raw);
      }

      const scenario = this.takeMatchingScenario("POST", "/connect/token", ["approved"]);
      if (scenario?.params.delayMs) {
        await delay(scenario.params.delayMs);
      }

      const grantType = params.get("grant_type");
      if (grantType !== "client_credentials") {
        return c.json(
          {
            error: "unsupported_grant_type",
            error_description: "Only client_credentials is supported by the lab emulator.",
          },
          400
        );
      }

      const clientId = params.get("client_id") ?? "";
      const clientSecret = params.get("client_secret") ?? "";
      if (clientId !== this.config.clientId || clientSecret !== this.config.clientSecret) {
        return c.json(
          {
            error: "invalid_client",
            error_description:
              "Emulation mode only accepts the lab demo credentials (demo_client_id / demo_secret). Real credentials are rejected and never forwarded to Wompi.",
          },
          401
        );
      }

      const expiresIn = scenario?.params.expiresIn ?? this.config.tokenTtlSeconds;
      const token = `lab_tok_${randomBytes(24).toString("hex")}`;
      this.data.tokens.push({
        token,
        expiresAtMs: this.clock.now() + expiresIn * 1000,
        clientId,
      });
      if (this.data.tokens.length > 100) {
        this.data.tokens.splice(0, this.data.tokens.length - 100);
      }
      this.persist();

      return c.json({
        access_token: token,
        token_type: "Bearer",
        expires_in: expiresIn,
        scope: params.get("audience") ?? "wompi_api",
      });
    });
  }

  // ---------------------------------------------------------------------------
  // REST listener
  // ---------------------------------------------------------------------------

  private originFor(c: Context): string {
    if (this.config.publicBaseUrl) return this.config.publicBaseUrl;
    return new URL(c.req.url).origin;
  }

  private registerRestRoutes(): void {
    this.restApp.get("/", (c) =>
      c.json({
        provider: LAB_PROVIDER,
        simulation: true,
        message: "Integration Lab SV REST emulator. No real money moves through this service.",
        endpoints: {
          oauth: this.authUrl
            ? `${this.authUrl}/connect/token`
            : "http://localhost:4011/connect/token",
          admin: "/_lab/health",
        },
      })
    );

    this.restApp.post("/EnlacePago", async (c) => {
      const body = await readJson(c);
      if (body === undefined) {
        return c.json({ message: "Invalid JSON body" }, 400);
      }
      const parsed = createLinkSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Validation failed", errors: zodIssues(parsed.error) }, 400);
      }

      let montoCents: number | null = null;
      if (parsed.data.monto !== null && parsed.data.monto !== undefined) {
        try {
          montoCents = toCents(parsed.data.monto);
        } catch (err) {
          return c.json({ message: err instanceof Error ? err.message : "Invalid monto" }, 400);
        }
      }

      const scenario = this.takeMatchingScenario("POST", "/EnlacePago", WEBHOOK_MODIFIER_SCENARIOS);
      const link = this.createLink({
        nombreProducto: parsed.data.nombreProducto,
        identificadorEnlaceComercio: parsed.data.identificadorEnlaceComercio ?? null,
        idAplicativo: parsed.data.idAplicativo ?? null,
        montoCents,
        configuracion: parsed.data.configuracion ?? null,
        datosAdicionales: parsed.data.datosAdicionales ?? null,
        webhookMode: webhookModeFromScenario(scenario),
        webhookDelayMs: scenario?.params.delayMs ?? 500,
      });

      return c.json(this.createLinkResponse(link, this.originFor(c)));
    });

    this.restApp.get("/EnlacePago", (c) => {
      const origin = this.originFor(c);
      const idsParam = c.req.query("Ids");
      const ids = idsParam
        ? idsParam
            .split(",")
            .map((value) => Number(value.trim()))
            .filter((value) => Number.isInteger(value))
        : null;
      const activo = c.req.query("Activo");
      const nombre = c.req.query("Nombre");

      let links = [...this.data.links];
      if (ids && ids.length > 0) {
        links = links.filter((link) => ids.includes(link.idEnlace));
      }
      if (activo !== undefined) {
        const expected = activo.toLowerCase() === "true";
        links = links.filter((link) => link.activo === expected);
      }
      if (nombre) {
        const needle = nombre.toLowerCase();
        links = links.filter((link) => link.nombreProducto.toLowerCase().includes(needle));
      }

      const page = Math.max(1, Number(c.req.query("PaginaActual") ?? "1") || 1);
      const pageSize = Math.min(
        100,
        Math.max(1, Number(c.req.query("CantidadPorPagina") ?? "20") || 20)
      );
      const start = (page - 1) * pageSize;
      const items = links
        .slice(start, start + pageSize)
        .map((link) => this.serializeLink(link, origin));

      return c.json({
        paginaActual: page,
        cantidadPorPagina: pageSize,
        totalDeElementos: links.length,
        resultado: items,
        totalPaginas: Math.max(1, Math.ceil(links.length / pageSize)),
      });
    });

    this.restApp.get("/EnlacePago/:id", (c) => {
      const link = this.findLink(Number(c.req.param("id")));
      if (!link) {
        return c.json({ message: "Enlace de pago no encontrado" }, 404);
      }
      return c.json(this.serializeLink(link, this.originFor(c)));
    });

    this.restApp.post("/TransaccionCompra", async (c) => {
      const body = await readJson(c);
      if (body === undefined) {
        return c.json({ message: "Invalid JSON body" }, 400);
      }
      const parsed = createTransactionSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Validation failed", errors: zodIssues(parsed.error) }, 400);
      }

      let amountCents: number;
      try {
        amountCents = toCents(parsed.data.monto);
      } catch (err) {
        return c.json({ message: err instanceof Error ? err.message : "Invalid monto" }, 400);
      }

      const scenario = this.takeMatchingScenario("POST", "/TransaccionCompra", [
        "approved",
        "declined",
        ...WEBHOOK_MODIFIER_SCENARIOS,
      ]);
      const outcome: "approved" | "declined" =
        scenario?.scenario === "declined" ? "declined" : "approved";
      const webhookUrl = parsed.data.configuracion?.urlWebhook ?? this.config.webhookUrl ?? null;

      const tx = this.createTransaction({
        amountCents,
        customer: {
          nombre: parsed.data.nombreCliente,
          email: parsed.data.emailCliente,
        },
        idExterno: parsed.data.idExterno ?? null,
        idEnlace: null,
        webhookUrl,
        webhookMode: webhookModeFromScenario(scenario),
        webhookDelayMs: scenario?.params.delayMs ?? 500,
        outcome,
        synthetic: false,
      });

      return c.json({
        idTransaccion: tx.id,
        esReal: false,
        esAprobada: tx.state === "approved",
        codigoAutorizacion: tx.codigoAutorizacion,
        mensaje: tx.mensaje,
        formaPago: tx.formaPago,
        monto: fromCents(tx.amountCents),
        idExterno: tx.idExterno,
      });
    });

    this.restApp.get("/TransaccionCompra", (c) => {
      let transactions = [...this.data.transactions];
      const resultado = c.req.query("resultadoTransaccion");
      if (resultado) {
        transactions = transactions.filter(
          (tx) =>
            this.resultadoForState(tx.state) === resultado ||
            this.resultadoCodeForState(tx.state) === resultado
        );
      }
      const email = c.req.query("emailCliente");
      if (email) {
        const needle = email.toLowerCase();
        transactions = transactions.filter((tx) => tx.customer.email.toLowerCase() === needle);
      }

      const page = Math.max(1, Number(c.req.query("PaginaActual") ?? "1") || 1);
      const pageSize = Math.min(
        100,
        Math.max(1, Number(c.req.query("CantidadPorPagina") ?? "20") || 20)
      );
      const start = (page - 1) * pageSize;
      const items = transactions
        .slice(start, start + pageSize)
        .map((tx) => this.serializeTransactionOutput(tx));

      return c.json({
        paginaActual: page,
        cantidadPorPagina: pageSize,
        totalDeElementos: transactions.length,
        resultado: items,
        totalPaginas: Math.max(1, Math.ceil(transactions.length / pageSize)),
      });
    });

    this.restApp.get("/TransaccionCompra/:id", (c) => {
      const tx = this.findTransaction(c.req.param("id"));
      if (!tx) {
        return c.json({ message: "Transacción no encontrada" }, 404);
      }
      return c.json(this.serializeTransactionOutput(tx));
    });

    this.restApp.get("/_lab/checkout/:id", (c) => {
      const link = this.findLink(Number(c.req.param("id")));
      if (!link) return c.html(this.checkoutNotFoundHtml(), 404);
      return c.html(this.checkoutHtml(link));
    });

    this.restApp.post("/_lab/checkout/:id/pay", async (c) => {
      const link = this.findLink(Number(c.req.param("id")));
      if (!link) {
        if (wantsJson(c)) return c.json({ message: "Enlace de pago no encontrado" }, 404);
        return c.html(this.checkoutNotFoundHtml(), 404);
      }

      const contentType = c.req.header("content-type") ?? "";
      let resultRaw: string | undefined;
      let montoRaw: string | undefined;
      if (contentType.includes("application/json")) {
        const body = await readJson(c);
        if (body && typeof body === "object") {
          const record = body as Record<string, unknown>;
          if (typeof record.result === "string") resultRaw = record.result;
          if (typeof record.monto === "number") montoRaw = String(record.monto);
          else if (typeof record.monto === "string") montoRaw = record.monto;
        }
      } else {
        const raw = await c.req.text();
        const params = new URLSearchParams(raw);
        resultRaw = params.get("result") ?? undefined;
        montoRaw = params.get("monto") ?? undefined;
      }

      const result: "approved" | "declined" | null =
        resultRaw === "declined" ? "declined" : resultRaw === "approved" ? "approved" : null;
      if (!result) {
        if (wantsJson(c)) {
          return c.json({ message: "result must be approved or declined" }, 400);
        }
        return c.html(this.checkoutErrorHtml("El resultado debe ser approved o declined."), 400);
      }

      let amountCents = link.montoCents;
      if (amountCents === null) {
        if (!montoRaw) {
          if (wantsJson(c)) {
            return c.json({ message: "monto is required for open-amount links" }, 400);
          }
          return c.html(
            this.checkoutErrorHtml("El enlace no tiene monto fijo; indique monto."),
            400
          );
        }
        try {
          amountCents = toCents(Number(montoRaw));
        } catch (err) {
          const message = err instanceof Error ? err.message : "Invalid monto";
          if (wantsJson(c)) return c.json({ message }, 400);
          return c.html(this.checkoutErrorHtml(message), 400);
        }
      }

      const tx = this.createTransaction({
        amountCents,
        customer: {
          nombre: "Cliente de laboratorio",
          email: "cliente@lab.invalid",
        },
        idExterno: null,
        idEnlace: link.idEnlace,
        webhookUrl: link.configuracion.urlWebhook ?? this.config.webhookUrl ?? null,
        webhookMode: link.webhookMode,
        webhookDelayMs: link.webhookDelayMs,
        outcome: "pending",
        synthetic: false,
      });
      this.applyTransition(
        tx,
        result,
        result === "approved" ? "checkout approved (simulation)" : "checkout declined (simulation)"
      );

      if (wantsJson(c)) {
        return c.json({
          idTransaccion: tx.id,
          estado: tx.state,
          esAprobada: tx.state === "approved",
          monto: fromCents(tx.amountCents),
          idEnlace: link.idEnlace,
        });
      }
      return c.html(this.checkoutResultHtml(link, tx));
    });
  }

  // ---------------------------------------------------------------------------
  // Admin API
  // ---------------------------------------------------------------------------

  private registerAdminRoutes(): void {
    this.restApp.get("/_lab/health", (c) =>
      c.json({
        status: "ok",
        provider: LAB_PROVIDER,
        simulation: true,
        contractVersion: LAB_CONTRACT_VERSION,
        verifiedAt: LAB_CONTRACT_VERIFIED_AT,
        time: this.clock.nowIso(),
      })
    );

    this.restApp.get("/_lab/state", (c) => c.json(this.getStateSnapshot()));

    this.restApp.get("/_lab/scenarios", (c) =>
      c.json({ scenarios: Object.values(SCENARIO_CATALOG) })
    );

    this.restApp.put("/_lab/scenario", async (c) => {
      const body = await readJson(c);
      if (body === undefined) return c.json({ message: "Invalid JSON body" }, 400);
      const parsed = scenarioInputSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Invalid scenario", errors: zodIssues(parsed.error) }, 400);
      }
      const active = this.setScenario(parsed.data);
      return c.json({ scenario: active });
    });

    this.restApp.delete("/_lab/scenario", (c) => {
      this.clearScenario();
      return c.json({ ok: true });
    });

    this.restApp.post("/_lab/reset", async (c) => {
      const body = await readJson(c);
      if (body === undefined) return c.json({ message: "Invalid JSON body" }, 400);
      const parsed = resetSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Invalid reset body", errors: zodIssues(parsed.error) }, 400);
      }
      this.reset(parsed.data);
      return c.json({ ok: true, seed: this.data.seed, clock: this.clock.nowIso() });
    });

    this.restApp.get("/_lab/requests", (c) => {
      const limit = Math.min(500, Math.max(1, Number(c.req.query("limit") ?? "100") || 100));
      const requests = this.data.requests.slice(-limit);
      return c.json({ total: this.data.requests.length, requests });
    });

    this.restApp.get("/_lab/transactions", (c) =>
      c.json({
        transactions: this.data.transactions.map((tx) => this.serializeTransactionAdmin(tx)),
      })
    );

    this.restApp.get("/_lab/links", (c) => c.json({ links: this.data.links }));

    this.restApp.get("/_lab/webhooks", (c) => c.json({ webhooks: this.data.webhooks }));

    this.restApp.post("/_lab/transactions/:id/advance", async (c) => {
      const body = await readJson(c);
      if (body === undefined) return c.json({ message: "Invalid JSON body" }, 400);
      const parsed = advanceSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Invalid advance body", errors: zodIssues(parsed.error) }, 400);
      }
      try {
        const tx = this.advanceTransaction(c.req.param("id"), parsed.data.to, parsed.data.reason);
        return c.json({ transaction: this.serializeTransactionAdmin(tx) });
      } catch (err) {
        if (err instanceof LabNotFoundError) {
          return c.json({ message: err.message }, 404);
        }
        if (err instanceof InvalidTransitionError) {
          return c.json({ message: err.message }, 409);
        }
        throw err;
      }
    });

    this.restApp.post("/_lab/webhooks/:id/deliver", async (c) => {
      const body = await readJson(c);
      if (body === undefined) return c.json({ message: "Invalid JSON body" }, 400);
      const parsed = deliverSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Invalid delivery body", errors: zodIssues(parsed.error) }, 400);
      }
      try {
        const deliveries = await this.deliverWebhook(c.req.param("id"), {
          result: parsed.data.result,
          url: parsed.data.url,
          mode: parsed.data.mode,
        });
        return c.json({ deliveries });
      } catch (err) {
        if (err instanceof LabNotFoundError) {
          return c.json({ message: err.message }, 404);
        }
        if (err instanceof Error) {
          return c.json({ message: err.message }, 400);
        }
        throw err;
      }
    });

    this.restApp.post("/_lab/clock/advance", async (c) => {
      const body = await readJson(c);
      if (body === undefined) return c.json({ message: "Invalid JSON body" }, 400);
      const parsed = clockAdvanceSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Invalid clock body", errors: zodIssues(parsed.error) }, 400);
      }
      const result = this.advanceClock(parsed.data.ms);
      return c.json(result);
    });

    this.restApp.post("/_lab/seed", async (c) => {
      const body = await readJson(c);
      if (body === undefined) return c.json({ message: "Invalid JSON body" }, 400);
      const parsed = seedSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ message: "Invalid seed body", errors: zodIssues(parsed.error) }, 400);
      }
      try {
        const created = this.seedTransactions({
          count: parsed.data.count ?? 3,
          amount: parsed.data.amount ?? 10,
          result: parsed.data.result ?? "approved",
        });
        return c.json({
          transactions: created.map((tx) => this.serializeTransactionAdmin(tx)),
        });
      } catch (err) {
        if (err instanceof MoneyValidationError) {
          return c.json({ message: err.message }, 400);
        }
        throw err;
      }
    });
  }

  private registerFallbacks(): void {
    for (const app of [this.restApp, this.authApp]) {
      app.notFound((c) => c.json({ message: "Not found" }, 404));
      app.onError((err, c) => {
        console.error("[Integration Lab SV] Unhandled error:", err);
        return c.json({ message: "Internal lab error" }, 500);
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Domain operations
  // ---------------------------------------------------------------------------

  private createLink(input: {
    nombreProducto: string;
    identificadorEnlaceComercio: string | null;
    idAplicativo: string | null;
    montoCents: number | null;
    configuracion: z.infer<typeof linkConfigSchema> | null;
    datosAdicionales: Record<string, string> | null;
    webhookMode: LabWebhookMode;
    webhookDelayMs: number;
  }): LabPaymentLink {
    const config = input.configuracion ?? {};
    const link: LabPaymentLink = {
      idEnlace: this.nextLinkId(),
      idAplicativo: input.idAplicativo,
      identificadorEnlaceComercio: input.identificadorEnlaceComercio,
      nombreProducto: input.nombreProducto,
      montoCents: input.montoCents,
      activo: true,
      createdAt: this.clock.nowIso(),
      configuracion: {
        urlWebhook: config.urlWebhook ?? null,
        urlRedirect: config.urlRedirect ?? null,
        urlRetorno: config.urlRetorno ?? null,
        emailsNotificacion: config.emailsNotificacion ?? null,
        notificarTransaccionCliente: config.notificarTransaccionCliente ?? null,
      },
      datosAdicionales: input.datosAdicionales,
      cantidadPagosExitosos: 0,
      cantidadIntentoPagoFallidos: 0,
      transacciones: [],
      webhookMode: input.webhookMode,
      webhookDelayMs: input.webhookDelayMs,
    };
    this.data.links.push(link);
    this.persist();
    return link;
  }

  private createLinkResponse(link: LabPaymentLink, origin: string) {
    const checkoutUrl = `${origin}/_lab/checkout/${link.idEnlace}`;
    return {
      idEnlace: link.idEnlace,
      urlQrCodeEnlace: `${checkoutUrl}?source=qr`,
      urlEnlace: checkoutUrl,
      estaProductivo: false,
      urlEnlaceLargo: checkoutUrl,
    };
  }

  private serializeLink(link: LabPaymentLink, origin: string) {
    const transactions = link.transacciones
      .map((id) => this.findTransaction(id))
      .filter((tx): tx is LabTransaction => Boolean(tx));
    const latest = transactions.length > 0 ? transactions[transactions.length - 1] : undefined;
    const checkoutUrl = `${origin}/_lab/checkout/${link.idEnlace}`;

    return {
      idAplicativo: link.idAplicativo,
      nombreEnlace: link.identificadorEnlaceComercio,
      monto: link.montoCents === null ? null : fromCents(link.montoCents),
      nombreProducto: link.nombreProducto,
      usable: link.activo,
      transaccionCompra: latest
        ? this.serializeTransactionOutput(latest)
        : this.emptyTransactionOutput(),
      cantidadIntentoPagoFallidos: link.cantidadIntentoPagoFallidos,
      formaPago: {
        permitirTarjetaCreditoDebido: true,
        permitirPagoConPuntoAgricola: false,
        permitirPagoEnCuotasAgricola: false,
        permitirPagoEnBitcoin: false,
        permitePagoQuickPay: false,
        permitePagoNequi: false,
      },
      infoProducto: { descripcionProducto: null, urlImagenProducto: null },
      configuracion: {
        urlRedirect: link.configuracion.urlRedirect,
        esMontoEditable: link.montoCents === null,
        esCantidadEditable: false,
        cantidadPorDefecto: 1,
        duracionInterfazIntentoMinutos: 30,
        urlRetorno: link.configuracion.urlRetorno,
        emailsNotificacion: link.configuracion.emailsNotificacion,
        urlWebhook: link.configuracion.urlWebhook,
        telefonosNotificacion: null,
        notificarTransaccionCliente: link.configuracion.notificarTransaccionCliente,
      },
      cantidadMaximaCuotas: null,
      transacciones:
        transactions.length > 0
          ? transactions.map((tx) => this.serializeTransactionOutput(tx))
          : null,
      nombreAplicativo: "Integration Lab SV",
      cantidadPagosExitosos: link.cantidadPagosExitosos,
      imagenes: null,
      vigencia: { fechaInicio: link.createdAt, fechaFin: null },
      limitesDeUso: { cantidadMaximaPagosExitosos: null, cantidadMaximaPagosFallidos: null },
      datosAdicionales: link.datosAdicionales,
      idGrupoTarjetas: null,
      idEnlace: link.idEnlace,
      urlQrCodeEnlace: `${checkoutUrl}?source=qr`,
      urlEnlace: checkoutUrl,
      estaProductivo: false,
      urlEnlaceLargo: checkoutUrl,
    };
  }

  private emptyTransactionOutput() {
    return {
      datosAdicionales: null,
      resultadoTransaccion: "Pendiente" as const,
      fechaTransaccion: null,
      montoOriginal: null,
      idTransaccion: null,
      esReal: false,
      esAprobada: false,
      codigoAutorizacion: null,
      mensaje: null,
      formaPago: "PagoNormal" as const,
      monto: 0,
      idExterno: null,
    };
  }

  private resultadoForState(state: TransactionState): LabResultado {
    switch (state) {
      case "approved":
        return "ExitosaAprobada";
      case "declined":
        return "ExitosaDeclinada";
      case "expired":
        return "Fallida";
      default:
        return "Pendiente";
    }
  }

  private resultadoCodeForState(state: TransactionState): string {
    switch (state) {
      case "approved":
        return "0";
      case "declined":
        return "1";
      case "expired":
        return "2";
      default:
        return "Pendiente";
    }
  }

  private serializeTransactionOutput(tx: LabTransaction) {
    return {
      datosAdicionales: null,
      resultadoTransaccion: this.resultadoForState(tx.state),
      fechaTransaccion: tx.createdAt,
      montoOriginal: fromCents(tx.amountCents),
      idTransaccion: tx.id,
      esReal: false,
      esAprobada: tx.state === "approved",
      codigoAutorizacion: tx.codigoAutorizacion,
      mensaje: tx.mensaje,
      formaPago: tx.formaPago,
      monto: fromCents(tx.amountCents),
      idExterno: tx.idExterno,
    };
  }

  private serializeTransactionAdmin(tx: LabTransaction) {
    return {
      id: tx.id,
      idEnlace: tx.idEnlace,
      idExterno: tx.idExterno,
      amountCents: tx.amountCents,
      monto: fromCents(tx.amountCents),
      currency: tx.currency,
      state: tx.state,
      resultado: this.resultadoForState(tx.state),
      esAprobada: tx.state === "approved",
      codigoAutorizacion: tx.codigoAutorizacion,
      mensaje: tx.mensaje,
      formaPago: tx.formaPago,
      customer: tx.customer,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt,
      expiresAt: tx.expiresAt,
      webhookUrl: tx.webhookUrl,
      webhookMode: tx.webhookMode,
      idIntentoPago: tx.idIntentoPago,
      history: tx.history,
      syntheticSeed: tx.syntheticSeed,
    };
  }

  private createTransaction(input: {
    amountCents: number;
    customer: { nombre: string; email: string };
    idExterno: string | null;
    idEnlace: number | null;
    webhookUrl: string | null;
    webhookMode: LabWebhookMode;
    webhookDelayMs: number;
    outcome: "approved" | "declined" | "pending";
    synthetic: boolean;
  }): LabTransaction {
    const now = this.clock.nowIso();
    const tx: LabTransaction = {
      id: this.nextTransactionId(),
      idEnlace: input.idEnlace,
      idExterno: input.idExterno,
      amountCents: input.amountCents,
      currency: "USD",
      state: "created",
      codigoAutorizacion: null,
      mensaje: null,
      formaPago: "PagoNormal",
      customer: input.customer,
      createdAt: now,
      updatedAt: now,
      expiresAt: null,
      webhookUrl: input.webhookUrl,
      webhookMode: input.webhookMode,
      webhookDelayMs: input.webhookDelayMs,
      idIntentoPago: `LAB-ATT-${this.rng.hex(6).toUpperCase()}`,
      history: [
        {
          from: null,
          to: "created",
          at: now,
          reason: input.synthetic ? "seeded" : "created",
        },
      ],
      syntheticSeed: input.synthetic,
    };
    this.data.transactions.push(tx);
    if (input.idEnlace !== null) {
      const link = this.findLink(input.idEnlace);
      link?.transacciones.push(tx.id);
    }

    this.applyTransition(tx, "pending", "processing", { persist: false });
    if (input.outcome === "pending") {
      tx.expiresAt = this.clock.iso(this.clock.now() + 15 * 60 * 1000);
    } else {
      this.applyTransition(
        tx,
        input.outcome,
        input.outcome === "approved"
          ? "payment approved (simulation)"
          : "payment declined (simulation)",
        { persist: false, triggerWebhook: true }
      );
    }
    this.persist();
    return tx;
  }

  private applyTransition(
    tx: LabTransaction,
    to: TransactionState,
    reason: string,
    options: { persist?: boolean; triggerWebhook?: boolean } = {}
  ): void {
    const from = tx.state;
    if (!ALLOWED_TRANSITIONS[from].includes(to)) {
      throw new InvalidTransitionError(`Illegal transition from "${from}" to "${to}"`);
    }
    tx.state = to;
    tx.updatedAt = this.clock.nowIso();
    tx.history.push({ from, to, at: tx.updatedAt, reason });

    switch (to) {
      case "approved": {
        tx.expiresAt = null;
        tx.codigoAutorizacion ??= `AUTH-${this.rng.digits(6)}`;
        tx.mensaje = "Transacción aprobada (simulación)";
        if (tx.idEnlace !== null) {
          const link = this.findLink(tx.idEnlace);
          if (link) link.cantidadPagosExitosos += 1;
        }
        if (options.triggerWebhook !== false) {
          void this.deliverWebhooksForTransaction(tx, {
            result: "ExitosaAprobada",
            synthetic: false,
          });
        }
        break;
      }
      case "declined": {
        tx.expiresAt = null;
        tx.codigoAutorizacion = null;
        tx.mensaje = "Transacción declinada (simulación)";
        if (tx.idEnlace !== null) {
          const link = this.findLink(tx.idEnlace);
          if (link) link.cantidadIntentoPagoFallidos += 1;
        }
        break;
      }
      case "expired": {
        tx.expiresAt = null;
        tx.codigoAutorizacion = null;
        tx.mensaje = "Transacción expirada (simulación)";
        break;
      }
      case "pending": {
        tx.mensaje = "Transacción pendiente (simulación)";
        break;
      }
      default: {
        tx.mensaje = "Transacción creada (simulación)";
      }
    }

    if (options.persist !== false) {
      this.persist();
    }
  }

  advanceTransaction(
    id: string,
    to: "pending" | "approved" | "declined" | "expired",
    reason?: string
  ): LabTransaction {
    const tx = this.findTransaction(id);
    if (!tx) throw new LabNotFoundError(`Transaction ${id} not found`);
    this.applyTransition(tx, to, reason ?? "advanced by lab admin");
    return tx;
  }

  advanceClock(ms: number): { clock: string; expired: string[] } {
    this.clock.advance(ms);
    const now = this.clock.now();
    const expired: string[] = [];
    for (const tx of this.data.transactions) {
      if (tx.state === "pending" && tx.expiresAt && Date.parse(tx.expiresAt) <= now) {
        this.applyTransition(tx, "expired", "expired by virtual clock", { persist: false });
        expired.push(tx.id);
      }
    }
    this.persist();
    return { clock: this.clock.nowIso(), expired };
  }

  seedTransactions(input: {
    count: number;
    amount: number;
    result: "approved" | "declined" | "pending";
  }): LabTransaction[] {
    const amountCents = toCents(input.amount);
    const created: LabTransaction[] = [];
    for (let index = 0; index < input.count; index++) {
      const tx = this.createTransaction({
        amountCents,
        customer: {
          nombre: `Cliente de ejemplo ${index + 1}`,
          email: `cliente${index + 1}@lab.invalid`,
        },
        idExterno: `SEED-${index + 1}`,
        idEnlace: null,
        webhookUrl: null,
        webhookMode: "normal",
        webhookDelayMs: 0,
        outcome: input.result,
        synthetic: true,
      });
      created.push(tx);
    }
    return created;
  }

  private buildWebhookPayload(tx: LabTransaction, result: LabResultado) {
    const link = tx.idEnlace !== null ? this.findLink(tx.idEnlace) : undefined;
    return {
      IdCuenta: "lab_account_sv",
      FechaTransaccion: tx.createdAt,
      Monto: fromCents(tx.amountCents),
      ModuloUtilizado: "PagoNormal",
      FormaPagoUtilizada: "PagoNormal",
      IdTransaccion: tx.id,
      ResultadoTransaccion: result,
      CodigoAutorizacion: result === "ExitosaAprobada" ? tx.codigoAutorizacion : null,
      IdIntentoPago: tx.idIntentoPago,
      Cantidad: 1,
      EsProductiva: false,
      Aplicativo: {
        Id: "lab_app",
        Nombre: "Integration Lab SV",
        Url: null,
      },
      EnlacePago: link
        ? {
            Id: link.idEnlace,
            IdentificadorEnlaceComercio: link.identificadorEnlaceComercio,
            NombreProducto: link.nombreProducto,
          }
        : null,
      cliente: {
        Nombre: tx.customer.nombre,
        Email: tx.customer.email,
      },
    };
  }

  private validateWebhookUrl(
    rawUrl: string
  ): { allowed: true } | { allowed: false; reason: string } {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return { allowed: false, reason: "Invalid webhook URL" };
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { allowed: false, reason: "Only http(s) webhook destinations are allowed" };
    }
    const host = url.hostname.toLowerCase();
    if (isLoopbackHost(host) || this.config.allowedWebhookHosts.has(host)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Webhook destination host "${host}" is not allowed. Only loopback hosts and explicitly allowlisted internal hosts are permitted.`,
    };
  }

  private async deliverWebhooksForTransaction(
    tx: LabTransaction,
    options: {
      result: LabResultado;
      synthetic: boolean;
      url?: string | undefined;
      mode?: LabWebhookMode | undefined;
    }
  ): Promise<WebhookDelivery[]> {
    const url = options.url ?? tx.webhookUrl ?? this.config.webhookUrl;
    if (!url) return [];
    const mode = options.mode ?? tx.webhookMode;
    const planned: Array<{ result: LabResultado; synthetic: boolean }> =
      mode === "duplicate"
        ? [
            { result: options.result, synthetic: options.synthetic },
            { result: options.result, synthetic: options.synthetic },
          ]
        : mode === "out_of_order"
          ? [
              { result: options.result, synthetic: options.synthetic },
              // Stale event delivered after the final result; always marked synthetic.
              { result: "Pendiente", synthetic: true },
            ]
          : [{ result: options.result, synthetic: options.synthetic }];
    const deliveries: WebhookDelivery[] = [];

    for (const item of planned) {
      const delivery: WebhookDelivery = {
        id: this.nextRecordId("LAB-WH"),
        transactionId: tx.id,
        url,
        status: mode === "lost" ? "dropped" : "pending",
        attempts: 0,
        responseStatus: null,
        error: mode === "lost" ? "Delivery dropped by lab scenario lost_webhook" : null,
        synthetic: item.synthetic,
        signatureValid: mode !== "invalid_signature",
        result: item.result,
        createdAt: this.clock.nowIso(),
        deliveredAt: null,
      };
      this.data.webhooks.push(delivery);
      deliveries.push(delivery);
    }
    this.persist();

    for (const delivery of deliveries) {
      if (mode === "lost") continue;
      const raw = JSON.stringify(this.buildWebhookPayload(tx, delivery.result));
      const signingMode = mode === "out_of_order" ? "normal" : mode;
      await this.sendWebhookDelivery(delivery, raw, signingMode, tx.webhookDelayMs);
    }
    return deliveries;
  }

  private async sendWebhookDelivery(
    delivery: WebhookDelivery,
    rawBody: string,
    mode: LabWebhookMode,
    delayMs: number
  ): Promise<void> {
    if (mode === "delayed" && delayMs > 0) {
      await delay(delayMs);
    }

    const validation = this.validateWebhookUrl(delivery.url);
    if (!validation.allowed) {
      delivery.status = "blocked";
      delivery.error = validation.reason;
      this.persist();
      return;
    }

    delivery.attempts += 1;
    const secret =
      mode === "invalid_signature"
        ? `${this.config.webhookSecret}:invalid-signature`
        : this.config.webhookSecret;
    const signature = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");

    try {
      const response = await fetch(delivery.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          wompi_hash: signature,
          "x-lab-simulation": "true",
          ...(delivery.synthetic ? { "x-lab-synthetic-event": "true" } : {}),
        },
        body: rawBody,
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
      await response.text().catch(() => "");
      delivery.responseStatus = response.status;
      delivery.status = response.ok ? "delivered" : "failed";
      delivery.error = response.ok ? null : `Receiver responded HTTP ${response.status}`;
      delivery.deliveredAt = this.clock.nowIso();
    } catch (err) {
      delivery.status = "failed";
      delivery.error = err instanceof Error ? err.message : String(err);
    }
    this.persist();
  }

  deliverWebhook(
    transactionId: string,
    options: {
      result?: LabResultado | undefined;
      url?: string | undefined;
      synthetic?: boolean | undefined;
      mode?: LabWebhookMode | undefined;
    } = {}
  ): Promise<WebhookDelivery[]> {
    const tx = this.findTransaction(transactionId);
    if (!tx) throw new LabNotFoundError(`Transaction ${transactionId} not found`);
    const url = options.url ?? tx.webhookUrl ?? this.config.webhookUrl;
    if (!url) {
      throw new Error(
        "No webhook destination configured for this transaction. Pass url or configure configuracion.urlWebhook."
      );
    }
    return this.deliverWebhooksForTransaction(tx, {
      result: options.result ?? this.resultadoForState(tx.state),
      synthetic: options.synthetic ?? true,
      url,
      mode: options.mode ?? "normal",
    });
  }

  // ---------------------------------------------------------------------------
  // Simulated checkout HTML
  // ---------------------------------------------------------------------------

  private checkoutHtml(link: LabPaymentLink): string {
    const amountLabel =
      link.montoCents === null
        ? "Monto abierto (lo define el pagador en la simulación)"
        : `$${fromCents(link.montoCents).toFixed(2)} USD`;
    const amountField =
      link.montoCents === null
        ? `<label class="field">Monto (USD)
            <input name="monto" type="number" step="0.01" min="0.01" value="10.00" required />
          </label>`
        : "";

    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SIMULACIÓN — ${escapeHtml(link.nombreProducto)}</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b1220; color: #f0f5fa; padding: 16px; box-sizing: border-box; }
    main { width: min(100%, 480px); background: #111c2c; border: 1px solid #304053; border-radius: 20px; padding: 24px; box-sizing: border-box; }
    .badge { display: inline-block; background: #946000; color: #fff; font-weight: 700; font-size: 12px; letter-spacing: 0.04em; padding: 6px 10px; border-radius: 999px; }
    h1 { font-size: 24px; line-height: 1.2; margin: 16px 0 8px; overflow-wrap: anywhere; }
    .amount { font-size: 32px; font-weight: 700; margin: 12px 0 4px; }
    .muted { color: #afc0d0; font-size: 14px; line-height: 1.5; }
    form { display: grid; gap: 12px; margin-top: 20px; }
    .field { display: grid; gap: 6px; font-size: 14px; color: #afc0d0; }
    input { min-height: 44px; border-radius: 10px; border: 1px solid #304053; background: #192638; color: #f0f5fa; padding: 0 12px; font-size: 16px; }
    button { min-height: 44px; border-radius: 10px; border: 0; font-size: 15px; font-weight: 600; cursor: pointer; padding: 0 16px; }
    .approve { background: #93b4ff; color: #08142a; }
    .decline { background: transparent; color: #ff8291; border: 1px solid #ff8291; }
    button:focus-visible, input:focus-visible { outline: 3px solid #a8c3ff; outline-offset: 2px; }
  </style>
</head>
<body>
  <main>
    <span class="badge">SIMULACIÓN — NO ES UN PAGO REAL</span>
    <h1>${escapeHtml(link.nombreProducto)}</h1>
    <p class="amount">${escapeHtml(amountLabel)}</p>
    <p class="muted">Enlace de pago simulado #${link.idEnlace}. Este checkout pertenece a Integration Lab SV y no procesa dinero ni solicita datos reales.</p>
    <form method="post" action="/_lab/checkout/${link.idEnlace}/pay">
      ${amountField}
      <button class="approve" type="submit" name="result" value="approved">Simular pago aprobado</button>
      <button class="decline" type="submit" name="result" value="declined">Simular pago rechazado</button>
    </form>
  </main>
</body>
</html>`;
  }

  private checkoutResultHtml(link: LabPaymentLink, tx: LabTransaction): string {
    const approved = tx.state === "approved";
    const statusLabel = approved ? "Pago simulado aprobado" : "Pago simulado rechazado";
    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SIMULACIÓN — Resultado</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b1220; color: #f0f5fa; padding: 16px; box-sizing: border-box; }
    main { width: min(100%, 480px); background: #111c2c; border: 1px solid #304053; border-radius: 20px; padding: 24px; box-sizing: border-box; }
    .badge { display: inline-block; background: #946000; color: #fff; font-weight: 700; font-size: 12px; padding: 6px 10px; border-radius: 999px; }
    h1 { font-size: 24px; margin: 16px 0 8px; }
    .status { font-weight: 700; font-size: 18px; color: ${approved ? "#58d4a4" : "#ff8291"}; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; margin: 16px 0; font-size: 14px; }
    dt { color: #afc0d0; }
    dd { margin: 0; overflow-wrap: anywhere; }
    a { color: #93b4ff; }
  </style>
</head>
<body>
  <main>
    <span class="badge">SIMULACIÓN — NO ES UN PAGO REAL</span>
    <h1>${escapeHtml(statusLabel)}</h1>
    <p class="status">${escapeHtml(statusLabel)}</p>
    <dl>
      <dt>Producto</dt><dd>${escapeHtml(link.nombreProducto)}</dd>
      <dt>Monto</dt><dd>$${fromCents(tx.amountCents).toFixed(2)} USD</dd>
      <dt>Transacción</dt><dd>${escapeHtml(tx.id)}</dd>
      <dt>Enlace</dt><dd>#${link.idEnlace}</dd>
    </dl>
    <p><a href="/_lab/checkout/${link.idEnlace}">Volver al checkout simulado</a></p>
  </main>
</body>
</html>`;
  }

  private checkoutNotFoundHtml(): string {
    return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>SIMULACIÓN — Enlace no encontrado</title></head>
<body style="font-family: system-ui, sans-serif; padding: 24px; background: #0b1220; color: #f0f5fa;">
  <h1>SIMULACIÓN — NO ES UN PAGO REAL</h1>
  <p>El enlace de pago simulado no existe en este laboratorio.</p>
</body>
</html>`;
  }

  private checkoutErrorHtml(message: string): string {
    return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>SIMULACIÓN — Error</title></head>
<body style="font-family: system-ui, sans-serif; padding: 24px; background: #0b1220; color: #f0f5fa;">
  <h1>SIMULACIÓN — NO ES UN PAGO REAL</h1>
  <p>${escapeHtml(message)}</p>
</body>
</html>`;
  }
}

// -----------------------------------------------------------------------------
// Server lifecycle
// -----------------------------------------------------------------------------

export interface RunningEmulator {
  restUrl: string;
  authUrl: string;
  restPort: number;
  authPort: number;
  wompiConfig: {
    clientId: string;
    clientSecret: string;
    region: "sv";
    apiBaseUrl: string;
    authBaseUrl: string;
  };
  emulator: LabEmulator;
  reset(options?: { seed?: number | undefined; initialTime?: string | undefined }): void;
  close(): Promise<void>;
}

function formatHostForUrl(host: string): string {
  if (host === "0.0.0.0" || host === "::") return "127.0.0.1";
  if (host.includes(":") && !host.startsWith("[")) return `[${host}]`;
  return host;
}

function waitForListening(server: Server): Promise<void> {
  if (server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    const onError = (err: Error) => {
      server.off("listening", onListening);
      reject(err);
    };
    server.once("listening", onListening);
    server.once("error", onError);
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err);
      else resolve();
    });
    server.closeAllConnections?.();
  });
}

export async function createEmulator(config: LabConfig = {}): Promise<LabEmulator> {
  return LabEmulator.create(config);
}

export async function startEmulator(config: LabConfig = {}): Promise<RunningEmulator> {
  const emulator = await createEmulator(config);
  const host = emulator.config.host;

  const restServer = serve({
    fetch: emulator.restApp.fetch,
    port: emulator.config.restPort,
    hostname: host,
  }) as unknown as Server;
  const authServer = serve({
    fetch: emulator.authApp.fetch,
    port: emulator.config.authPort,
    hostname: host,
  }) as unknown as Server;

  try {
    await Promise.all([waitForListening(restServer), waitForListening(authServer)]);
  } catch (err) {
    restServer.close();
    authServer.close();
    emulator.closePersistence();
    throw err;
  }

  const restPort = (restServer.address() as AddressInfo).port;
  const authPort = (authServer.address() as AddressInfo).port;
  const urlHost = formatHostForUrl(host);
  const restUrl = `http://${urlHost}:${restPort}`;
  const authUrl = `http://${urlHost}:${authPort}`;
  emulator.restUrl = restUrl;
  emulator.authUrl = authUrl;

  return {
    restUrl,
    authUrl,
    restPort,
    authPort,
    wompiConfig: {
      clientId: emulator.config.clientId,
      clientSecret: emulator.config.clientSecret,
      region: "sv",
      apiBaseUrl: restUrl,
      authBaseUrl: authUrl,
    },
    emulator,
    reset(options) {
      emulator.reset(options);
    },
    async close() {
      emulator.closePersistence();
      await Promise.all([closeServer(restServer), closeServer(authServer)]);
    },
  };
}
