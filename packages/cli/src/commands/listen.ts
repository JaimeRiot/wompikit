import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { WompiWebhookPayload } from "@wompikit/types";
import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";
import pc from "picocolors";
import { getEnvValue } from "../env.js";

export interface ListenOptions {
  port?: number | undefined;
  secret?: string | undefined;
  forwardTo?: string | undefined;
  cwd?: string | undefined;
  /**
   * Maximum accepted request body size in bytes. Requests above this limit are
   * rejected with `413 Payload Too Large`. Defaults to 1 MiB.
   */
  maxBodyBytes?: number | undefined;
}

/**
 * Default body size limit for the local listener (1 MiB). Real Wompi webhook
 * payloads are a few KB; the limit only exists to protect the dev process.
 */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

/** A structural problem found while inspecting an incoming webhook payload. */
export interface WebhookPayloadIssue {
  field: string;
  problem: string;
}

/**
 * Validates the shape of an incoming webhook payload before it is used for
 * logging or parsing. `Monto` is optional (it may be absent in incomplete
 * payloads) but must be a finite number in USD when present.
 *
 * Never throws: it returns the list of issues so the caller can respond with
 * `400` instead of crashing the listener process.
 */
export function validateWebhookPayload(payload: unknown): WebhookPayloadIssue[] {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return [{ field: "(root)", problem: "payload must be a JSON object" }];
  }

  const record = payload as Record<string, unknown>;
  const issues: WebhookPayloadIssue[] = [];

  for (const field of [
    "IdTransaccion",
    "ResultadoTransaccion",
    "ModuloUtilizado",
    "FechaTransaccion",
  ] as const) {
    if (typeof record[field] !== "string" || (record[field] as string).trim() === "") {
      issues.push({ field, problem: "must be a non-empty string" });
    }
  }

  if (
    typeof record.FechaTransaccion === "string" &&
    record.FechaTransaccion.trim() !== "" &&
    Number.isNaN(Date.parse(record.FechaTransaccion))
  ) {
    issues.push({ field: "FechaTransaccion", problem: "must be a valid ISO-8601 date string" });
  }

  if (
    record.Monto !== undefined &&
    (typeof record.Monto !== "number" || !Number.isFinite(record.Monto))
  ) {
    issues.push({ field: "Monto", problem: "must be a finite number in USD when present" });
  }

  return issues;
}

/**
 * Formats a webhook amount in USD without ever throwing. Wompi webhooks send
 * `Monto` already expressed in USD (e.g. `2.5` means `$2.50`), so no division
 * is applied. Missing or non-numeric values degrade to a safe label.
 */
function formatMonto(monto: unknown): string {
  return typeof monto === "number" && Number.isFinite(monto)
    ? `$${monto.toFixed(2)} USD`
    : "no informado";
}

export function startWebhookListener(options: ListenOptions = {}): Server {
  const port = options.port ?? 4242;
  const secret = options.secret ?? getEnvValue("WOMPI_WEBHOOK_SECRET", { cwd: options.cwd });
  const forwardTo = options.forwardTo;
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "POST") {
      res.writeHead(405, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Method not allowed. Only POST accepted." }));
      return;
    }

    const chunks: Buffer[] = [];
    let receivedBytes = 0;
    let bodyTooLarge = false;

    req.on("data", (chunk: Buffer) => {
      if (bodyTooLarge) return;

      receivedBytes += chunk.length;
      if (receivedBytes > maxBodyBytes) {
        bodyTooLarge = true;
        chunks.length = 0; // Release what was already buffered.
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: `Payload too large. Maximum accepted body is ${maxBodyBytes} bytes.`,
          })
        );
        req.resume(); // Drain the rest of the request without buffering it.
        return;
      }

      chunks.push(chunk);
    });

    req.on("end", async () => {
      if (bodyTooLarge) return;

      try {
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const signature = (req.headers.wompi_hash as string) || "";

        console.log(
          pc.bold(pc.cyan(`\n[${new Date().toLocaleTimeString()}] 📨 Webhook Recibido!`))
        );

        let payload: WompiWebhookPayload;

        if (secret) {
          if (!signature) {
            console.log(` ${pc.red("✗")} Webhook rechazado: falta el encabezado wompi_hash`);
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Missing wompi_hash signature" }));
            return;
          }

          try {
            payload = verifyWebhookSignature({
              payload: rawBody,
              signature,
              secret,
              tolerance: 0, // In dev/local listen mode, disable strict replay check
            });
            console.log(` ${pc.green("✓")} Firma criptográfica válida`);
          } catch (err) {
            console.log(
              ` ${pc.red("✗")} Firma inválida: ${err instanceof Error ? err.message : String(err)}`
            );
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Invalid signature" }));
            return;
          }
        } else {
          try {
            payload = JSON.parse(rawBody) as WompiWebhookPayload;
            console.log(
              ` ${pc.yellow("!")} Sin WOMPI_WEBHOOK_SECRET: payload aceptado sin verificar firma (modo desarrollo)`
            );
          } catch {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Malformed JSON" }));
            return;
          }
        }

        // Validate the payload shape BEFORE formatting/parsing it: incomplete
        // or oddly-typed payloads must return 400, never crash the listener.
        const issues = validateWebhookPayload(payload);
        if (issues.length > 0) {
          console.log(` ${pc.red("✗")} Payload inválido (${issues.length} problema(s)):`);
          for (const issue of issues) {
            console.log(`   - ${issue.field}: ${issue.problem}`);
          }
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid webhook payload", details: issues }));
          return;
        }

        const event = parseWebhook(payload);
        console.log(` Evento: ${pc.bold(pc.green(event.type))}`);
        console.log(
          ` Transacción: ${pc.white(payload.IdTransaccion)} | Monto: ${pc.white(formatMonto(payload.Monto))}`
        );
        console.log(
          ` Resultado: ${pc.white(payload.ResultadoTransaccion)} | Módulo: ${pc.white(payload.ModuloUtilizado)}`
        );

        // Forward to target URL if requested
        if (forwardTo) {
          try {
            console.log(` ↪ Reenviando a: ${pc.blue(forwardTo)}...`);
            const forwardRes = await fetch(forwardTo, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                wompi_hash: signature,
              },
              body: rawBody,
            });
            console.log(` ${pc.green("✓")} Destino respondió HTTP ${forwardRes.status}`);
          } catch (fwdErr) {
            console.log(
              ` ${pc.red("✗")} Error al reenviar al destino: ${fwdErr instanceof Error ? fwdErr.message : String(fwdErr)}`
            );
          }
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ received: true, event: event.type }));
      } catch (err) {
        // Last-resort guard: an unexpected error must never kill the process
        // nor leave the request hanging.
        const message = err instanceof Error ? err.message : String(err);
        console.log(` ${pc.red("✗")} Error procesando el webhook: ${message}`);
        if (!res.headersSent) {
          res.writeHead(400, { "Content-Type": "application/json" });
          // Expose only a generic error; the internal message is logged above.
          res.end(JSON.stringify({ error: "Invalid webhook payload" }));
        } else {
          res.end();
        }
      }
    });
  });

  // Bind to loopback only: the listener has no auth in dev mode and must not
  // be reachable from other machines on the LAN.
  server.listen(port, "127.0.0.1", () => {
    console.log(
      pc.bold(pc.green(`\n🎧 WompiKit Webhook Listener activo en: http://127.0.0.1:${port}`))
    );
    if (forwardTo) {
      console.log(`↪ Reenvío automático hacia: ${pc.cyan(forwardTo)}`);
    }
    console.log(pc.gray("Esperando eventos entrantes... (Presiona Ctrl+C para detener)\n"));
  });

  return server;
}
