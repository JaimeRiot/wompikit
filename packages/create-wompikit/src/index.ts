import { Command } from "commander";
import pc from "picocolors";
import prompts from "prompts";
import { scaffoldProject } from "./scaffold.js";

const program = new Command();

program
  .name("create-wompikit")
  .description("Scaffold a modern Wompi Central America payments integration")
  .argument("[project-name]", "Nombre de la carpeta del proyecto")
  .option("-t, --template <template>", "Plantilla (nextjs-app, express-api, node-script)")
  .option("-p, --pm <packageManager>", "Gestor de paquetes (pnpm, npm, yarn)", "pnpm")
  .option(
    "--local",
    "Enlaza los paquetes del monorepo local con pnpm (requiere pnpm build en la raíz)"
  )
  .action(async (projectNameArg, options) => {
    console.log(pc.bold(pc.cyan("\n✨ Bienvenido a create-wompikit ✨\n")));

    let projectName = projectNameArg;
    let template = options.template;
    const packageManager = options.pm;

    if (!projectName) {
      const res = await prompts({
        type: "text",
        name: "projectName",
        message: "¿Nombre del proyecto?",
        initial: "mi-tienda-wompi",
      });
      projectName = res.projectName;
    }

    if (!projectName) {
      console.log(pc.red("Operación cancelada."));
      process.exit(1);
    }

    if (!template) {
      const res = await prompts({
        type: "select",
        name: "template",
        message: "¿Qué arquitectura deseas utilizar?",
        choices: [
          {
            title: "Next.js App Router (Fullstack React + Webhooks)",
            value: "nextjs-app",
          },
          {
            title: "Express REST API (Backend Node.js clásico)",
            value: "express-api",
          },
          {
            title: "Node Script (Automatización / CLI rápida)",
            value: "node-script",
          },
        ],
        initial: 0,
      });
      template = res.template;
    }

    try {
      const dir = scaffoldProject({
        projectName,
        template,
        packageManager,
        local: Boolean(options.local),
      });

      const wompikitExec =
        packageManager === "npm"
          ? "npx wompikit"
          : packageManager === "yarn"
            ? "yarn wompikit"
            : "pnpm exec wompikit";

      console.log(pc.bold(pc.green(`\n✓ Proyecto inicializado con éxito en ${dir}\n`)));
      console.log(pc.cyan("Comandos para iniciar:"));
      console.log(`  cd ${projectName}`);
      console.log(`  ${packageManager} install`);
      if (template !== "nextjs-app") {
        // The Node templates run the compiled output: build before dev/start.
        console.log(`  ${packageManager} run build`);
      }
      console.log(`  ${packageManager} run dev`);
      if (template !== "node-script") {
        const target =
          template === "nextjs-app"
            ? "http://localhost:3000/api/webhooks"
            : "http://localhost:3000/webhooks/wompi";
        console.log(
          `  ${wompikitExec} test webhook --target ${target} --secret tu_webhook_secret_aqui`
        );
      }
      console.log("");
    } catch (err: unknown) {
      console.log(pc.red(`\n✗ Error: ${err instanceof Error ? err.message : String(err)}\n`));
      process.exit(1);
    }
  });

export { program };

if (process.argv[1]?.includes("create-wompikit")) {
  program.parse();
}
