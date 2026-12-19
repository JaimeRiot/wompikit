import { resolve } from "node:path";
import pc from "picocolors";
import { readEnvFile } from "../env.js";

export interface DoctorResult {
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasWebhookSecret: boolean;
  credentialsValid: boolean | null;
  authEndpointReachable: boolean;
  apiEndpointReachable: boolean;
  clockDriftSeconds: number;
}

export interface DoctorOptions {
  fetchFn?: typeof fetch | undefined;
  env?: Record<string, string | undefined> | undefined;
  cwd?: string | undefined;
}

const TOKEN_ENDPOINT = "https://id.wompi.sv/connect/token";
const API_ENDPOINT = "https://api.wompi.sv";

function buildEnv(cwd: string): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    ...readEnvFile(resolve(cwd, ".env")),
  };
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && value !== "") env[key] = value;
  }
  return env;
}

export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorResult> {
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const env = options.env ?? buildEnv(options.cwd ?? process.cwd());

  console.log(pc.bold("\n🔍 Diagnosticando entorno y conectividad con Wompi...\n"));

  const clientId = env.WOMPI_CLIENT_ID ?? env.WOMPIKIT_CLIENT_ID;
  const clientSecret = env.WOMPI_CLIENT_SECRET ?? env.WOMPIKIT_CLIENT_SECRET;
  const webhookSecret = env.WOMPI_WEBHOOK_SECRET ?? env.WOMPIKIT_WEBHOOK_SECRET;

  const hasClientId = Boolean(clientId);
  const hasClientSecret = Boolean(clientSecret);
  const hasWebhookSecret = Boolean(webhookSecret);

  // 1. Environment variables (from the process and from a local .env file)
  if (hasClientId) {
    console.log(` ${pc.green("✓")} WOMPI_CLIENT_ID detectado`);
  } else {
    console.log(` ${pc.red("✗")} WOMPI_CLIENT_ID no configurado`);
  }

  if (hasClientSecret) {
    console.log(` ${pc.green("✓")} WOMPI_CLIENT_SECRET detectado`);
  } else {
    console.log(` ${pc.red("✗")} WOMPI_CLIENT_SECRET no configurado`);
  }

  if (hasWebhookSecret) {
    console.log(` ${pc.green("✓")} WOMPI_WEBHOOK_SECRET detectado`);
  } else {
    console.log(
      ` ${pc.yellow("!")} WOMPI_WEBHOOK_SECRET no configurado (requerido para validar firmas)`
    );
  }

  // 2. Credential validation: ask the OAuth server for a token
  let credentialsValid: boolean | null = null;
  if (clientId && clientSecret) {
    try {
      const body = new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
        audience: "wompi_api",
      });
      const res = await fetchFn(TOKEN_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: body.toString(),
      });

      if (!res.ok) {
        credentialsValid = false;
        console.log(` ${pc.red("✗")} Credenciales rechazadas por OAuth (HTTP ${res.status})`);
      } else {
        const data = (await res.json().catch(() => null)) as { access_token?: unknown } | null;
        credentialsValid = typeof data?.access_token === "string" && data.access_token.length > 0;
        if (credentialsValid) {
          console.log(` ${pc.green("✓")} Credenciales válidas (token OAuth obtenido)`);
        } else {
          console.log(` ${pc.red("✗")} OAuth respondió sin access_token`);
        }
      }
    } catch (err) {
      credentialsValid = false;
      console.log(
        ` ${pc.red("✗")} No se pudieron validar las credenciales: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } else {
    console.log(
      ` ${pc.yellow("!")} Validación de credenciales omitida: faltan WOMPI_CLIENT_ID o WOMPI_CLIENT_SECRET`
    );
  }

  // 3. Connectivity check
  let authEndpointReachable = false;
  try {
    const res = await fetchFn(TOKEN_ENDPOINT, {
      method: "HEAD",
    });
    authEndpointReachable = res.status !== 0;
    console.log(` ${pc.green("✓")} Conectividad con OAuth (id.wompi.sv): OK (${res.status})`);
  } catch (err) {
    console.log(` ${pc.red("✗")} No se pudo conectar con id.wompi.sv`);
  }

  let apiEndpointReachable = false;
  let serverDate: string | null = null;
  try {
    const res = await fetchFn(API_ENDPOINT, { method: "HEAD" });
    apiEndpointReachable = res.status !== 0;
    serverDate = res.headers.get("date");
    console.log(` ${pc.green("✓")} Conectividad con API (api.wompi.sv): OK (${res.status})`);
  } catch (err) {
    console.log(` ${pc.red("✗")} No se pudo conectar con api.wompi.sv`);
  }

  // 4. System clock drift check
  let clockDriftSeconds = 0;
  if (serverDate) {
    const serverTimestamp = new Date(serverDate).getTime();
    const localTimestamp = Date.now();
    clockDriftSeconds = Math.abs(localTimestamp - serverTimestamp) / 1000;

    if (clockDriftSeconds <= 5) {
      console.log(
        ` ${pc.green("✓")} Sincronización horaria (desfase: ${clockDriftSeconds.toFixed(1)}s): ÓPTIMA`
      );
    } else if (clockDriftSeconds <= 30) {
      console.log(
        ` ${pc.yellow("!")} Desfase horario moderado (${clockDriftSeconds.toFixed(1)}s). Recomendado sincronizar NTP.`
      );
    } else {
      console.log(
        ` ${pc.red("✗")} Desfase horario crítico (${clockDriftSeconds.toFixed(1)}s). Podría causar rechazo de webhooks.`
      );
    }
  }

  const allGood =
    hasClientId &&
    hasClientSecret &&
    credentialsValid === true &&
    authEndpointReachable &&
    apiEndpointReachable &&
    clockDriftSeconds < 30;

  if (allGood) {
    console.log(pc.bold(pc.green("\n✅ Credenciales y conectividad verificadas.\n")));
  } else {
    console.log(pc.bold(pc.yellow("\n⚠️ Hay puntos pendientes en la configuración.\n")));
  }

  return {
    hasClientId,
    hasClientSecret,
    hasWebhookSecret,
    credentialsValid,
    authEndpointReachable,
    apiEndpointReachable,
    clockDriftSeconds,
  };
}
