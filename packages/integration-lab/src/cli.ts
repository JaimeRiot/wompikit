import { parseArgs } from "node:util";
import { SCENARIO_NAMES } from "./contracts.js";
import {
  LAB_DEFAULT_AUTH_PORT,
  LAB_DEFAULT_REST_PORT,
  LAB_DEFAULT_WEBHOOK_SECRET,
  type LabConfig,
  startEmulator,
} from "./emulator.js";

type CliValue = string | boolean | string[] | undefined;

function stringValue(value: CliValue): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function numberValue(value: CliValue): number | undefined {
  const raw = stringValue(value);
  if (raw === undefined || raw.trim() === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function envString(name: string): string | undefined {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === "" ? undefined : raw;
}

function envInt(name: string): number | undefined {
  const raw = envString(name);
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function printJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

function usage(): string {
  return `Integration Lab SV — local Wompi El Salvador emulator (simulation only)

Usage:
  wompikit-lab start [options]
  wompikit-lab health
  wompikit-lab scenario <name> [options]
  wompikit-lab reset [--seed <n>] [--initial-time <iso>]
  wompikit-lab inspect [state|requests|transactions|webhooks|links|health] [--limit <n>]
  wompikit-lab seed [--count <n>] [--amount <usd>] [--result approved|declined|pending]

Start options:
  --rest-port <port>          REST listener port (default 4010; env LAB_REST_PORT)
  --auth-port <port>          OAuth listener port (default 4011; env LAB_AUTH_PORT)
  --host <host>               Bind host (default 127.0.0.1; env LAB_HOST)
  --seed <n>                  Initial PRNG seed (default 42; env LAB_SEED)
  --store memory|sqlite       Storage backend (default memory; env LAB_STORE)
  --db <path>                 SQLite file path when --store sqlite (env LAB_DB_PATH)
  --webhook-url <url>         Default webhook destination (env LAB_WEBHOOK_URL)
  --webhook-secret <secret>   Fake signing secret (env LAB_WEBHOOK_SECRET)
  --allow-webhook-host <host> Extra allowed webhook host (repeatable)
  --admin-token <token>       Admin token for /_lab/* (env LAB_ADMIN_TOKEN)
  --initial-time <iso>        Fixed initial clock for reproducible runs
  --public-base-url <url>     Base URL used in simulated checkout links

Client options (scenario/reset/inspect/seed):
  --admin-url <url>           Lab REST URL (default http://127.0.0.1:4010)
  --token <token>             Admin token (env LAB_ADMIN_TOKEN)

Scenario options:
  --method <method>           Override the default request method
  --path <path>               Override the default request path
  --delay-ms <n>              Delay for timeout/delayed_webhook scenarios
  --expires-in <seconds>      Token TTL override (approved scenario on /connect/token)
  --seed <n>                  Reseed the lab for subsequent IDs
  --persistent                Keep the scenario active until cleared
  --remaining <n>             Number of matching requests the scenario applies to

Available scenarios:
  ${SCENARIO_NAMES.join(", ")}

Demo credentials: demo_client_id / demo_secret
Default fake webhook secret: ${LAB_DEFAULT_WEBHOOK_SECRET}
`;
}

async function adminFetch(
  baseUrl: string,
  token: string | undefined,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<unknown> {
  let url = baseUrl;
  while (url.endsWith("/")) url = url.slice(0, -1);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers["x-lab-admin-token"] = token;
  let body: string | undefined;
  if (init.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.body);
  }
  const response = await fetch(`${url}${path}`, {
    method: init.method ?? "GET",
    headers,
    ...(body !== undefined ? { body } : {}),
  });
  const text = await response.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // keep text
  }
  if (!response.ok) {
    throw new Error(
      `Request failed with HTTP ${response.status}: ${
        typeof data === "string" ? data : JSON.stringify(data)
      }`
    );
  }
  return data;
}

async function runStart(values: Record<string, CliValue>): Promise<void> {
  const env = process.env;
  const storeRaw = stringValue(values.store) ?? env.LAB_STORE ?? "memory";
  const config: LabConfig = {
    restPort: numberValue(values["rest-port"]) ?? envInt("LAB_REST_PORT") ?? LAB_DEFAULT_REST_PORT,
    authPort: numberValue(values["auth-port"]) ?? envInt("LAB_AUTH_PORT") ?? LAB_DEFAULT_AUTH_PORT,
    host: stringValue(values.host) ?? env.LAB_HOST ?? "127.0.0.1",
    adminToken: stringValue(values["admin-token"]) ?? envString("LAB_ADMIN_TOKEN"),
    clientId: envString("LAB_CLIENT_ID"),
    clientSecret: envString("LAB_CLIENT_SECRET"),
    webhookSecret:
      stringValue(values["webhook-secret"]) ??
      envString("LAB_WEBHOOK_SECRET") ??
      LAB_DEFAULT_WEBHOOK_SECRET,
    webhookUrl: stringValue(values["webhook-url"]) ?? envString("LAB_WEBHOOK_URL"),
    allowedWebhookHosts: [
      ...((values["allow-webhook-host"] as string[] | undefined) ?? []),
      ...(env.LAB_ALLOWED_WEBHOOK_HOSTS?.split(",") ?? []),
    ]
      .map((host) => host.trim())
      .filter(Boolean),
    corsOrigins: envString("LAB_CORS_ORIGINS")
      ?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    publicBaseUrl: envString("LAB_PUBLIC_BASE_URL"),
    initialTime: stringValue(values["initial-time"]) ?? envString("LAB_INITIAL_TIME"),
    seed: numberValue(values.seed) ?? envInt("LAB_SEED"),
    store: storeRaw === "sqlite" ? "sqlite" : "memory",
    dbPath: stringValue(values.db) ?? envString("LAB_DB_PATH"),
  };

  const running = await startEmulator(config);
  console.log("Integration Lab SV — SIMULACIÓN (no mueve dinero real)");
  console.log(`REST API:   ${running.restUrl}`);
  console.log(`OAuth:      ${running.authUrl}`);
  console.log(`Admin API:  ${running.restUrl}/_lab/health`);
  console.log(`Demo creds: ${running.wompiConfig.clientId} / ${running.wompiConfig.clientSecret}`);
  console.log(`Webhook secret (fake): ${running.emulator.config.webhookSecret}`);
  console.log(
    `WompiClient: new WompiClient({ clientId: "${running.wompiConfig.clientId}", clientSecret: "${running.wompiConfig.clientSecret}", region: "sv", apiBaseUrl: "${running.restUrl}", authBaseUrl: "${running.authUrl}" })`
  );
  if (running.emulator.config.adminToken) {
    console.log("Admin token: configured (send x-lab-admin-token on /_lab/* requests)");
  }
  console.log("Press Ctrl+C to stop.");

  const shutdown = async () => {
    await running.close();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    strict: false,
    options: {
      help: { type: "boolean", short: "h" },
      "rest-port": { type: "string" },
      "auth-port": { type: "string" },
      host: { type: "string" },
      seed: { type: "string" },
      store: { type: "string" },
      db: { type: "string" },
      "webhook-url": { type: "string" },
      "webhook-secret": { type: "string" },
      "allow-webhook-host": { type: "string", multiple: true },
      "admin-token": { type: "string" },
      "initial-time": { type: "string" },
      "public-base-url": { type: "string" },
      "admin-url": { type: "string" },
      token: { type: "string" },
      method: { type: "string" },
      path: { type: "string" },
      "delay-ms": { type: "string" },
      "expires-in": { type: "string" },
      persistent: { type: "boolean" },
      remaining: { type: "string" },
      limit: { type: "string" },
      count: { type: "string" },
      amount: { type: "string" },
      result: { type: "string" },
    },
  });

  if (values.help) {
    console.log(usage());
    return;
  }

  const command = positionals[0] ?? "start";
  const adminUrl =
    stringValue(values["admin-url"]) ??
    `http://127.0.0.1:${envInt("LAB_REST_PORT") ?? LAB_DEFAULT_REST_PORT}`;
  const adminToken = stringValue(values.token) ?? envString("LAB_ADMIN_TOKEN");

  switch (command) {
    case "start": {
      await runStart(values);
      return;
    }
    case "health": {
      printJson(await adminFetch(adminUrl, adminToken, "/_lab/health"));
      return;
    }
    case "scenario": {
      const name = positionals[1];
      if (!name || !SCENARIO_NAMES.includes(name as (typeof SCENARIO_NAMES)[number])) {
        throw new Error(
          `Unknown scenario "${name ?? ""}". Available: ${SCENARIO_NAMES.join(", ")}`
        );
      }
      const body: Record<string, unknown> = { scenario: name };
      const method = stringValue(values.method);
      const path = stringValue(values.path);
      if (method || path) {
        body.when = {
          ...(method ? { method } : {}),
          ...(path ? { path } : {}),
        };
      }
      const params: Record<string, unknown> = {};
      const delayMs = numberValue(values["delay-ms"]);
      const expiresIn = numberValue(values["expires-in"]);
      if (delayMs !== undefined) params.delayMs = delayMs;
      if (expiresIn !== undefined) params.expiresIn = expiresIn;
      if (Object.keys(params).length > 0) body.params = params;
      const seed = numberValue(values.seed);
      if (seed !== undefined) body.seed = seed;
      if (values.persistent === true) body.persistent = true;
      const remaining = numberValue(values.remaining);
      if (remaining !== undefined) body.remaining = remaining;
      printJson(await adminFetch(adminUrl, adminToken, "/_lab/scenario", { method: "PUT", body }));
      return;
    }
    case "reset": {
      const body: Record<string, unknown> = {};
      const seed = numberValue(values.seed);
      if (seed !== undefined) body.seed = seed;
      const initialTime = stringValue(values["initial-time"]);
      if (initialTime) body.initialTime = initialTime;
      printJson(await adminFetch(adminUrl, adminToken, "/_lab/reset", { method: "POST", body }));
      return;
    }
    case "inspect": {
      const target = positionals[1] ?? "state";
      const limit = numberValue(values.limit);
      const endpoints: Record<string, string> = {
        state: "/_lab/state",
        requests: `/_lab/requests${limit !== undefined ? `?limit=${limit}` : ""}`,
        transactions: "/_lab/transactions",
        webhooks: "/_lab/webhooks",
        links: "/_lab/links",
        health: "/_lab/health",
      };
      const endpoint = endpoints[target];
      if (!endpoint) {
        throw new Error(
          `Unknown inspect target "${target}". Use: state, requests, transactions, webhooks, links, health`
        );
      }
      printJson(await adminFetch(adminUrl, adminToken, endpoint));
      return;
    }
    case "seed": {
      const body: Record<string, unknown> = {};
      const count = numberValue(values.count);
      const amount = numberValue(values.amount);
      const result = stringValue(values.result);
      if (count !== undefined) body.count = count;
      if (amount !== undefined) body.amount = amount;
      if (result !== undefined) body.result = result;
      printJson(await adminFetch(adminUrl, adminToken, "/_lab/seed", { method: "POST", body }));
      return;
    }
    default: {
      throw new Error(`Unknown command "${command}". Run "wompikit-lab --help" for usage.`);
    }
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
