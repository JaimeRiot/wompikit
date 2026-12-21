import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type WompikitTemplate = "nextjs-app" | "express-api" | "node-script";

export interface ScaffoldOptions {
  projectName: string;
  template: WompikitTemplate;
  packageManager?: "pnpm" | "npm" | "yarn" | undefined;
  /**
   * Links the WompiKit packages from this monorepo checkout instead of the npm
   * registry. Useful for contributing to the monorepo or testing unreleased
   * changes. Requires pnpm and a previous `pnpm build` in the repository root.
   */
  local?: boolean | undefined;
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const LOCAL_PACKAGES = {
  "@wompikit/core": "packages/core",
  "@wompikit/types": "packages/types",
  "@wompikit/webhooks": "packages/webhooks",
  "@wompikit/cli": "packages/cli",
} as const;

function localLinkSpecifier(relativePath: string): string {
  return `link:${resolve(REPO_ROOT, relativePath)}`;
}

function assertLocalPackagesBuilt(): void {
  const required = [
    "packages/core/dist/index.js",
    "packages/types/dist/index.js",
    "packages/webhooks/dist/index.js",
    "packages/cli/dist/index.js",
  ];
  const missing = required.filter((file) => !existsSync(resolve(REPO_ROOT, file)));
  if (missing.length > 0) {
    throw new Error(
      "Los paquetes locales no están compilados. Ejecuta `pnpm build` en la raíz del monorepo antes de usar --local."
    );
  }
}

function wompikitDependencies(local: boolean): Record<string, string> {
  if (local) {
    return {
      "@wompikit/core": localLinkSpecifier(LOCAL_PACKAGES["@wompikit/core"]),
      "@wompikit/types": localLinkSpecifier(LOCAL_PACKAGES["@wompikit/types"]),
      "@wompikit/webhooks": localLinkSpecifier(LOCAL_PACKAGES["@wompikit/webhooks"]),
    };
  }
  return {
    "@wompikit/core": "^2.0.0",
    "@wompikit/types": "^2.0.0",
    "@wompikit/webhooks": "^1.1.0",
  };
}

const TYPESCRIPT_VERSION = "^6.0.3";
const TYPES_NODE_VERSION = "^22.20.2";

const ENV_TEMPLATE = `# Credenciales Wompi El Salvador (https://wompi.sv)
WOMPI_CLIENT_ID="tu_client_id_aqui"
WOMPI_CLIENT_SECRET="tu_client_secret_aqui"
WOMPI_WEBHOOK_SECRET="tu_webhook_secret_aqui"
WOMPI_REGION="sv"
`;

const GITIGNORE_TEMPLATE = `# Dependencies
node_modules/

# Build output
dist/
.next/
*.tsbuildinfo

# Environment (never commit real credentials)
.env
.env.local
.env.*.local

# Logs
*.log
`;

/**
 * tsconfig for Node.js templates: `tsc` emits `src/*.ts` to `dist/*.js`, which
 * is exactly what the generated `dev` script (`node dist/<entry>.js`) runs.
 */
const TSCONFIG_NODE = {
  compilerOptions: {
    target: "ES2022",
    lib: ["ES2022"],
    module: "NodeNext",
    moduleResolution: "NodeNext",
    types: ["node"],
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    forceConsistentCasingInFileNames: true,
    rootDir: "src",
    outDir: "dist",
    sourceMap: true,
  },
  include: ["src"],
};

/** tsconfig for the Next.js App Router template (`next dev` / `next build`). */
const TSCONFIG_NEXT = {
  compilerOptions: {
    target: "ES2022",
    lib: ["dom", "dom.iterable", "esnext"],
    module: "esnext",
    moduleResolution: "bundler",
    jsx: "preserve",
    strict: true,
    noEmit: true,
    allowJs: true,
    esModuleInterop: true,
    skipLibCheck: true,
    resolveJsonModule: true,
    isolatedModules: true,
    incremental: true,
    // TypeScript 6 no longer auto-includes @types/node: the route handlers read
    // process.env, so Node types must be declared explicitly.
    types: ["node"],
    plugins: [{ name: "next" }],
    paths: { "@/*": ["./*"] },
  },
  include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  exclude: ["node_modules"],
};

const NEXT_LAYOUT = `import type { ReactNode } from "react";

export const metadata = {
  title: "WompiKit App",
  description: "Aplicación Next.js creada con create-wompikit",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
`;

const NEXT_PAGE = `export default function HomePage() {
  return (
    <main style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>WompiKit</h1>
      <p>
        Webhook listo en <code>/api/webhooks</code>. Configura tus credenciales en{" "}
        <code>.env</code> y ejecuta <code>pnpm dev</code>.
      </p>
    </main>
  );
}
`;

const NEXT_WEBHOOK_ROUTE = `import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("wompi_hash") || "";

  try {
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET || "",
    });

    const event = parseWebhook(payload);
    console.log("Evento Wompi recibido:", event.type, payload.IdTransaccion);

    return Response.json({ received: true, event: event.type });
  } catch {
    return Response.json({ error: "Firma inválida" }, { status: 400 });
  }
}
`;

const EXPRESS_SERVER = `import { WompiClient } from "@wompikit/core";
import type { WompiRegion } from "@wompikit/types";
import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";
import express from "express";

const region = (process.env.WOMPI_REGION ?? "sv") as WompiRegion;

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID ?? "",
  clientSecret: process.env.WOMPI_CLIENT_SECRET ?? "",
  region,
});

const app = express();

app.get("/health", (_req, res) => {
  res.json({ status: "ok", region });
});

app.get("/account", async (_req, res) => {
  try {
    const account = await wompi.account.get();
    res.json(account);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "Error consultando la cuenta Wompi",
    });
  }
});

app.post("/webhooks/wompi", express.raw({ type: "*/*" }), (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
  const signature = String(req.headers.wompi_hash ?? "");
  const secret = process.env.WOMPI_WEBHOOK_SECRET ?? "";

  if (!secret) {
    res.status(500).json({ error: "WOMPI_WEBHOOK_SECRET no está configurado en .env" });
    return;
  }

  try {
    const payload = verifyWebhookSignature({ payload: rawBody, signature, secret });
    const event = parseWebhook(payload);
    console.log("Evento Wompi recibido:", event.type, payload.IdTransaccion);
    res.json({ received: true, event: event.type });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Webhook inválido",
    });
  }
});

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(\`WompiKit Express API escuchando en http://localhost:\${port}\`);
});
`;

const NODE_SCRIPT = `import { WompiClient } from "@wompikit/core";
import type { WompiRegion } from "@wompikit/types";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID ?? "",
  clientSecret: process.env.WOMPI_CLIENT_SECRET ?? "",
  region: (process.env.WOMPI_REGION ?? "sv") as WompiRegion,
});

async function main() {
  const link = await wompi.paymentLinks.create({
    nombreProducto: "Producto Demo WompiKit",
    monto: 15.0, // USD
  });
  console.log("Enlace de pago creado:", link.urlEnlace);
}

main().catch(console.error);
`;

interface TemplatePackageJson {
  name: string;
  version: string;
  private: boolean;
  type?: string;
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

function buildPackageJson(
  template: WompikitTemplate,
  packageName: string,
  local: boolean
): TemplatePackageJson {
  const wompikitCli = local ? localLinkSpecifier(LOCAL_PACKAGES["@wompikit/cli"]) : "^0.2.0";

  if (template === "nextjs-app") {
    return {
      name: packageName,
      version: "0.1.0",
      private: true,
      scripts: {
        dev: "next dev",
        build: "next build",
        start: "next start",
      },
      dependencies: {
        ...wompikitDependencies(local),
        next: "^16.5.3",
        react: "^19.0.0",
        "react-dom": "^19.0.0",
      },
      devDependencies: {
        "@types/node": TYPES_NODE_VERSION,
        "@types/react": "^19.0.0",
        "@types/react-dom": "^19.0.0",
        "@wompikit/cli": wompikitCli,
        typescript: TYPESCRIPT_VERSION,
      },
    };
  }

  const entry = template === "express-api" ? "server" : "index";

  return {
    name: packageName,
    version: "0.1.0",
    private: true,
    type: "module",
    scripts: {
      build: "tsc",
      // --env-file loads .env without adding a runtime dependency.
      dev: `node --env-file=.env dist/${entry}.js`,
      start: `node --env-file=.env dist/${entry}.js`,
    },
    dependencies: {
      ...wompikitDependencies(local),
      ...(template === "express-api" ? { express: "^4.21.2" } : {}),
    },
    devDependencies: {
      "@types/node": TYPES_NODE_VERSION,
      ...(template === "express-api" ? { "@types/express": "^4.17.21" } : {}),
      "@wompikit/cli": wompikitCli,
      typescript: TYPESCRIPT_VERSION,
    },
  };
}

function buildReadme(
  template: WompikitTemplate,
  packageName: string,
  packageManager: string
): string {
  const run = packageManager === "npm" ? "npm run" : `${packageManager} run`;
  const wompikit =
    packageManager === "npm"
      ? "npx wompikit"
      : packageManager === "yarn"
        ? "yarn wompikit"
        : "pnpm exec wompikit";

  if (template === "nextjs-app") {
    return `# ${packageName}

Plantilla \`nextjs-app\` (Next.js App Router) creada con **create-wompikit**.

## Estructura

- \`app/api/webhooks/route.ts\`: endpoint que verifica la firma HMAC de Wompi y parsea el evento.

## Próximos pasos

1. Revisa las credenciales en \`.env\`. Los valores de ejemplo permiten probar los webhooks sin credenciales reales.
2. Instala las dependencias: \`${packageManager} install\`
3. Inicia en desarrollo: \`${run} dev\` (escucha en \`http://localhost:3000\`)
4. En otra terminal, envía un webhook firmado: \`${wompikit} test webhook --target http://localhost:3000/api/webhooks --secret tu_webhook_secret_aqui\`
5. Para recibir eventos reales de Wompi, expón \`POST /api/webhooks\` con un túnel o \`${wompikit} listen\`.
`;
  }

  if (template === "express-api") {
    return `# ${packageName}

Plantilla \`express-api\` (Express + TypeScript) creada con **create-wompikit**.

## Estructura

- \`src/server.ts\`: servidor Express con \`GET /health\`, \`GET /account\` y \`POST /webhooks/wompi\`.

## Próximos pasos

1. Revisa las credenciales en \`.env\` (los scripts cargan el archivo con \`node --env-file=.env\`).
2. Instala las dependencias: \`${packageManager} install\`
3. Compila el proyecto: \`${run} build\`
4. Arranca el servidor: \`${run} dev\` (escucha en \`http://localhost:3000\`)
5. En otra terminal, envía un webhook firmado: \`${wompikit} test webhook --target http://localhost:3000/webhooks/wompi --secret tu_webhook_secret_aqui\`
`;
  }

  return `# ${packageName}

Plantilla \`node-script\` creada con **create-wompikit**.

## Estructura

- \`src/index.ts\`: script que crea un enlace de pago de ejemplo.

## Próximos pasos

1. Revisa las credenciales en \`.env\` (el script carga el archivo con \`node --env-file=.env\`).
2. Instala las dependencias: \`${packageManager} install\`
3. Compila el proyecto: \`${run} build\`
4. Ejecuta el script: \`${run} dev\`
`;
}

export function scaffoldProject(options: ScaffoldOptions): string {
  const { projectName, template, packageManager = "pnpm", local = false } = options;
  const targetDir = resolve(process.cwd(), projectName);
  // The npm package name must be the directory basename, never the raw path.
  const packageName = basename(targetDir);

  if (existsSync(targetDir)) {
    throw new Error(`El directorio "${projectName}" ya existe.`);
  }

  if (local) {
    if (packageManager !== "pnpm") {
      throw new Error("La opción --local usa enlaces de pnpm. Usa --pm pnpm o quita --local.");
    }
    assertLocalPackagesBuilt();
  }

  mkdirSync(targetDir, { recursive: true });

  // 1. .env, .env.example and .gitignore
  writeFileSync(resolve(targetDir, ".env.example"), ENV_TEMPLATE, "utf8");
  writeFileSync(resolve(targetDir, ".env"), ENV_TEMPLATE, "utf8");
  writeFileSync(resolve(targetDir, ".gitignore"), GITIGNORE_TEMPLATE, "utf8");

  // 2. tsconfig.json (coherent with the generated build/dev scripts)
  const tsconfig = template === "nextjs-app" ? TSCONFIG_NEXT : TSCONFIG_NODE;
  writeFileSync(resolve(targetDir, "tsconfig.json"), JSON.stringify(tsconfig, null, 2), "utf8");

  // 3. package.json
  const pkg = buildPackageJson(template, packageName, local);
  writeFileSync(resolve(targetDir, "package.json"), JSON.stringify(pkg, null, 2), "utf8");

  // 3b. pnpm overrides so linked local packages resolve their workspace:* deps
  if (local) {
    const overrides = Object.entries(LOCAL_PACKAGES)
      .map(
        ([name, path]) => `  ${JSON.stringify(name)}: ${JSON.stringify(localLinkSpecifier(path))}`
      )
      .join("\n");
    writeFileSync(
      resolve(targetDir, "pnpm-workspace.yaml"),
      `# Generado por create-wompikit --local: enlaza los paquetes del monorepo local.\n# Cuando los paquetes estén publicados en npm, borra este archivo y usa las versiones normales.\noverrides:\n${overrides}\n`,
      "utf8"
    );
  }

  // 4. Template source files
  if (template === "nextjs-app") {
    const appDir = resolve(targetDir, "app");
    const apiDir = resolve(appDir, "api/webhooks");
    mkdirSync(apiDir, { recursive: true });
    writeFileSync(resolve(appDir, "layout.tsx"), NEXT_LAYOUT, "utf8");
    writeFileSync(resolve(appDir, "page.tsx"), NEXT_PAGE, "utf8");
    writeFileSync(resolve(apiDir, "route.ts"), NEXT_WEBHOOK_ROUTE, "utf8");
  } else {
    const srcDir = resolve(targetDir, "src");
    mkdirSync(srcDir, { recursive: true });
    const entryName = template === "express-api" ? "server.ts" : "index.ts";
    const entryCode = template === "express-api" ? EXPRESS_SERVER : NODE_SCRIPT;
    writeFileSync(resolve(srcDir, entryName), entryCode, "utf8");
  }

  // 5. README.md
  writeFileSync(
    resolve(targetDir, "README.md"),
    buildReadme(template, packageName, packageManager),
    "utf8"
  );

  return targetDir;
}
