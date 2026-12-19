import { existsSync, readFileSync } from "node:fs";
import { generateWebhookSignature } from "@wompikit/webhooks";
import pc from "picocolors";
import { getEnvValue } from "../env.js";

export interface ReplayOptions {
  target: string;
  secret?: string | undefined;
  file?: string | undefined;
  fetchFn?: typeof fetch | undefined;
  cwd?: string | undefined;
}

export async function runReplay(idOrPath: string, options: ReplayOptions): Promise<boolean> {
  const { target, fetchFn = globalThis.fetch.bind(globalThis) } = options;

  const secret =
    options.secret && options.secret.trim() !== ""
      ? options.secret
      : getEnvValue("WOMPI_WEBHOOK_SECRET", { cwd: options.cwd });

  if (!secret) {
    console.log(pc.red("\n✗ Falta el secreto del webhook para firmar el evento."));
    console.log(
      pc.yellow("  Pasa --secret <secreto> o define WOMPI_WEBHOOK_SECRET en tu archivo .env.\n")
    );
    return false;
  }

  console.log(pc.bold(`\n🔁 Reenviando evento [${idOrPath}] hacia: ${pc.cyan(target)}`));

  let rawPayload: string;

  if (existsSync(idOrPath)) {
    rawPayload = readFileSync(idOrPath, "utf8");
  } else {
    // Generate simulated replay payload based on ID
    rawPayload = JSON.stringify({
      IdCuenta: "cuenta_replay",
      FechaTransaccion: new Date().toISOString(),
      Monto: 50.0, // USD, as sent by the real Wompi webhook
      ModuloUtilizado: "EnlacePago",
      FormaPagoUtilizada: "PagoNormal",
      IdTransaccion: idOrPath,
      ResultadoTransaccion: "ExitosaAprobada",
      CodigoAutorizacion: "AUTH_REPLAY_999",
      IdIntentoPago: "int_replay",
      Cantidad: 1,
      EsProductiva: false,
      Aplicativo: { Id: "app_replay", Nombre: "Replay Test", Url: "https://replay.wompikit.dev" },
      EnlacePago: null,
      cliente: { Nombre: "Replay Tester", Email: "replay@wompikit.dev" },
    });
  }

  const signature = generateWebhookSignature(rawPayload, secret);

  try {
    const res = await fetchFn(target, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        wompi_hash: signature,
        "User-Agent": "WompiKit-CLI-Replay/0.1.0",
      },
      body: rawPayload,
    });

    if (res.ok) {
      console.log(pc.green(`✓ Evento reenviado con éxito. Respuesta HTTP ${res.status}\n`));
      return true;
    }

    console.log(pc.red(`✗ Error en destino al recibir replay. HTTP ${res.status}\n`));
    return false;
  } catch (err: unknown) {
    console.log(
      pc.red(
        `✗ Error al conectar con ${target}: ${err instanceof Error ? err.message : String(err)}\n`
      )
    );
    return false;
  }
}
