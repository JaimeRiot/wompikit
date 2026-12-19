import { readFileSync } from "node:fs";
import { Command } from "commander";
import pc from "picocolors";
import { runDoctor } from "./commands/doctor.js";
import { startWebhookListener } from "./commands/listen.js";
import { runReplay } from "./commands/replay.js";
import { runTestWebhook } from "./commands/test-webhook.js";

// Read the version from package.json instead of hardcoding it, so `--version`
// can never drift from the published package. Resolves to
// packages/cli/package.json from both src/ (tsx) and dist/ (published build).
const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
) as { version: string };

const program = new Command();

program
  .name("wompikit")
  .description("WompiKit CLI — Developer Experience & Diagnostics for Wompi Central America")
  .version(packageJson.version, "-v, --version", "Muestra la versión instalada de WompiKit CLI");

program
  .command("doctor")
  .description(
    "Diagnostica credenciales (incluida su validez), conectividad y sincronización horaria con Wompi"
  )
  .action(async () => {
    await runDoctor();
  });

program
  .command("listen")
  .description("Inicia un servidor local para interceptar y depurar webhooks entrantes")
  .option("-p, --port <number>", "Puerto local", (val) => Number.parseInt(val, 10), 4242)
  .option("-s, --secret <secret>", "Clave secreta del webhook para verificar firmas HMAC")
  .option("-f, --forward-to <url>", "Reenvía el webhook recibido hacia una URL local")
  .action((options) => {
    startWebhookListener({
      port: options.port,
      secret: options.secret,
      forwardTo: options.forwardTo,
    });
  });

const testCmd = program.command("test").description("Herramientas de prueba y simulación");

testCmd
  .command("webhook")
  .description("Envía un webhook de prueba con firma válida a un endpoint objetivo")
  .requiredOption("-t, --target <url>", "URL objetivo donde enviar el webhook")
  .option("-s, --secret <secret>", "Clave secreta para firmar el webhook")
  .option(
    "--type <type>",
    "Tipo de evento (transaction.approved, transaction.declined, recurring.subscription_charged)",
    "transaction.approved"
  )
  .action(async (options) => {
    const ok = await runTestWebhook(options);
    if (!ok) process.exitCode = 1;
  });

program
  .command("replay <id>")
  .description("Reenvía un webhook previamente capturado o archivo JSON hacia un endpoint")
  .requiredOption("-t, --target <url>", "URL objetivo donde reenviar el evento")
  .option("-s, --secret <secret>", "Clave secreta para firmar el webhook")
  .action(async (id, options) => {
    const ok = await runReplay(id, options);
    if (!ok) process.exitCode = 1;
  });

program
  .command("docs")
  .description("Abre la documentación oficial de WompiKit en el navegador")
  .action(() => {
    const url = "https://wompikit.dev";
    console.log(`\n📚 Documentación oficial de WompiKit: ${pc.cyan(url)}\n`);
  });

export { program };

// Execute if run directly from CLI
if (process.argv[1]?.endsWith("wompikit") || process.argv[1]?.includes("cli/dist/index.js")) {
  program.parse();
}
