import type { WompiWebhookPayload } from "@wompikit/types";
import { generateWebhookSignature } from "@wompikit/webhooks";
import pc from "picocolors";
import { getEnvValue } from "../env.js";

export interface TestWebhookOptions {
  target: string;
  secret?: string | undefined;
  type?: string | undefined;
  fetchFn?: typeof fetch | undefined;
  cwd?: string | undefined;
}

export async function runTestWebhook(options: TestWebhookOptions): Promise<boolean> {
  const {
    target,
    type = "transaction.approved",
    fetchFn = globalThis.fetch.bind(globalThis),
  } = options;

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

  console.log(pc.bold(`\n🚀 Enviando webhook simulado de prueba a: ${pc.cyan(target)}`));

  const isDeclined = type === "transaction.declined";
  const isRecurring = type.startsWith("recurring.");

  const samplePayload: WompiWebhookPayload = {
    IdCuenta: "cuenta_simulada_123",
    FechaTransaccion: new Date().toISOString(),
    Monto: 39.99, // USD, as sent by the real Wompi webhook ($39.99)
    ModuloUtilizado: isRecurring ? "EnlacePagoRecurrente" : "EnlacePago",
    FormaPagoUtilizada: "PagoNormal",
    IdTransaccion: `tx_sim_${Date.now()}`,
    ResultadoTransaccion: isDeclined ? "ExitosaDeclinada" : "ExitosaAprobada",
    CodigoAutorizacion: isDeclined ? null : "AUTH_TEST_888",
    IdIntentoPago: "int_test_1",
    Cantidad: 1,
    EsProductiva: false,
    Aplicativo: { Id: "app_test", Nombre: "Tienda Demo", Url: "https://demo.wompikit.dev" },
    EnlacePago: null,
    cliente: {
      Nombre: "Carlos Hernandez",
      Email: "cliente.prueba@wompikit.dev",
    },
  };

  const rawBody = JSON.stringify(samplePayload);
  const signature = generateWebhookSignature(rawBody, secret);

  console.log(pc.gray(`Tipo de evento: ${type}`));
  console.log(pc.gray(`Firma generada (HMAC): ${signature.substring(0, 16)}...`));

  try {
    const res = await fetchFn(target, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        wompi_hash: signature,
        "User-Agent": "WompiKit-CLI/0.1.0",
      },
      body: rawBody,
    });

    const bodyText = await res.text().catch(() => "");

    if (res.ok) {
      console.log(pc.green(`\n✓ Servidor respondió con éxito HTTP ${res.status}:`));
      console.log(pc.gray(bodyText || "(Cuerpo vacío)"));
      console.log(pc.bold(pc.green("🎉 Webhook procesado correctamente!\n")));
      return true;
    }

    console.log(pc.red(`\n✗ El servidor respondió con error HTTP ${res.status}:`));
    console.log(pc.yellow(bodyText));
    return false;
  } catch (err: unknown) {
    console.log(pc.red(`\n✗ Error de conexión al intentar enviar webhook a ${target}:`));
    console.log(pc.red(err instanceof Error ? err.message : String(err)));
    return false;
  }
}
