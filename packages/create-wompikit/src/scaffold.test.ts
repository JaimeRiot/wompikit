import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { program } from "./index.js";
import { scaffoldProject } from "./scaffold.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TSC_BIN = join(REPO_ROOT, "node_modules", "typescript", "bin", "tsc");

/**
 * Minimal `express` type stand-in used only to typecheck the generated
 * `express-api` project offline: the monorepo does not install express and the
 * test must not hit the network. It mirrors the small API surface the template
 * uses (app.get/post/listen, express.raw, req.body/headers, res.status/json).
 */
const EXPRESS_STUB_TYPES = `interface Request {
  body: unknown;
  headers: Record<string, string | string[] | undefined>;
}
interface Response {
  status(code: number): Response;
  json(body: unknown): Response;
}
type RequestHandler = (req: Request, res: Response) => void | Promise<void>;
interface App {
  get(path: string, handler: RequestHandler): void;
  post(path: string, ...handlers: RequestHandler[]): void;
  listen(port: number, callback?: () => void): unknown;
}

declare function express(): App;
declare namespace express {
  function raw(options?: { type?: string }): RequestHandler;
  function json(options?: unknown): RequestHandler;
}
export = express;
`;

function linkPackage(projectDir: string, specifier: string, sourcePath: string): void {
  const target = join(projectDir, "node_modules", specifier);
  mkdirSync(dirname(target), { recursive: true });
  symlinkSync(sourcePath, target, "dir");
}

/**
 * Links the workspace packages (and their transitive type dependencies) into
 * the generated project so `tsc` can typecheck it without `pnpm install`.
 */
function linkWorkspaceDependencies(projectDir: string): void {
  linkPackage(projectDir, "@wompikit/core", join(REPO_ROOT, "packages/core"));
  linkPackage(projectDir, "@wompikit/types", join(REPO_ROOT, "packages/types"));
  linkPackage(projectDir, "@wompikit/webhooks", join(REPO_ROOT, "packages/webhooks"));
  linkPackage(projectDir, "@types/node", join(REPO_ROOT, "node_modules/@types/node"));
}

function installExpressTypeStub(projectDir: string): void {
  const stubDir = join(projectDir, "node_modules/express");
  mkdirSync(stubDir, { recursive: true });
  writeFileSync(
    join(stubDir, "package.json"),
    JSON.stringify(
      { name: "express", version: "0.0.0-test-stub", main: "index.js", types: "index.d.ts" },
      null,
      2
    ),
    "utf8"
  );
  writeFileSync(join(stubDir, "index.js"), "module.exports = {};\n", "utf8");
  writeFileSync(join(stubDir, "index.d.ts"), EXPRESS_STUB_TYPES, "utf8");
}

function runTsc(projectDir: string): void {
  try {
    execFileSync(process.execPath, [TSC_BIN, "--project", join(projectDir, "tsconfig.json")], {
      cwd: projectDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    const failure = err as { stdout?: string; stderr?: string; message: string };
    throw new Error(
      `tsc failed for ${projectDir}:\n${failure.stdout ?? ""}${failure.stderr ?? ""}${failure.message}`
    );
  }
}

describe("create-wompikit Test Suite", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = join(
      os.tmpdir(),
      `wompikit-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("exposes expected CLI command metadata", () => {
    expect(program.name()).toBe("create-wompikit");
    expect(program.description()).toContain("Wompi Central America");
    const options = program.options.map((o) => o.name());
    expect(options).toContain("template");
    expect(options).toContain("pm");
    expect(options).toContain("local");
  });

  it("scaffolds a nextjs-app template properly", () => {
    const targetDir = join(tempDir, "my-next-app");
    // Scaffold using absolute path as projectName or relative path from tempDir
    process.chdir(os.tmpdir());

    const resultDir = scaffoldProject({
      projectName: targetDir,
      template: "nextjs-app",
      packageManager: "pnpm",
    });

    expect(existsSync(resultDir)).toBe(true);
    expect(existsSync(join(resultDir, ".env"))).toBe(true);
    expect(existsSync(join(resultDir, ".env.example"))).toBe(true);
    expect(existsSync(join(resultDir, ".gitignore"))).toBe(true);
    expect(existsSync(join(resultDir, "tsconfig.json"))).toBe(true);
    expect(existsSync(join(resultDir, "app/layout.tsx"))).toBe(true);
    expect(existsSync(join(resultDir, "app/page.tsx"))).toBe(true);
    expect(existsSync(join(resultDir, "app/api/webhooks/route.ts"))).toBe(true);
    expect(existsSync(join(resultDir, "README.md"))).toBe(true);

    const pkg = JSON.parse(readFileSync(join(resultDir, "package.json"), "utf8"));
    // The package name is the directory basename, never the raw path.
    expect(pkg.name).toBe("my-next-app");
    // The scaffold must pin versions that actually exist on npm.
    expect(pkg.dependencies["@wompikit/core"]).toBe("^2.0.0");
    expect(pkg.dependencies["@wompikit/types"]).toBe("^2.0.0");
    expect(pkg.dependencies["@wompikit/webhooks"]).toBe("^1.1.0");
    // The generated dev/build scripts must have their runtime dependencies.
    expect(pkg.dependencies.next).toBeDefined();
    expect(pkg.dependencies.react).toBeDefined();
    expect(pkg.dependencies["react-dom"]).toBeDefined();
    expect(pkg.devDependencies["@types/node"]).toBeDefined();
    expect(pkg.devDependencies["@types/react"]).toBeDefined();
    expect(pkg.scripts.dev).toBe("next dev");
    expect(pkg.scripts.build).toBe("next build");

    const gitignore = readFileSync(join(resultDir, ".gitignore"), "utf8");
    expect(gitignore).toContain(".env");
    expect(gitignore).toContain("node_modules");
    expect(gitignore).toContain("dist");

    const routeContent = readFileSync(join(resultDir, "app/api/webhooks/route.ts"), "utf8");
    expect(routeContent).toContain("verifyWebhookSignature");
    expect(routeContent).toContain("parseWebhook");
  });

  it("scaffolds an express-api template properly", () => {
    const targetDir = join(tempDir, "my-express-api");

    const resultDir = scaffoldProject({
      projectName: targetDir,
      template: "express-api",
      packageManager: "npm",
    });

    expect(existsSync(resultDir)).toBe(true);
    expect(existsSync(join(resultDir, "src/server.ts"))).toBe(true);
    expect(existsSync(join(resultDir, ".gitignore"))).toBe(true);

    const serverContent = readFileSync(join(resultDir, "src/server.ts"), "utf8");
    expect(serverContent).toContain("WompiClient");
    expect(serverContent).toContain("verifyWebhookSignature");
    // The template must really be an Express server, not just a console.log.
    expect(serverContent).toContain("express.raw");
    expect(serverContent).toContain("app.listen");

    const pkg = JSON.parse(readFileSync(join(resultDir, "package.json"), "utf8"));
    expect(pkg.name).toBe("my-express-api");
    expect(pkg.dependencies.express).toBeDefined();
    expect(pkg.devDependencies["@types/express"]).toBeDefined();
    expect(pkg.devDependencies["@types/node"]).toBeDefined();
    expect(pkg.scripts.build).toBe("tsc");
    expect(pkg.scripts.dev).toBe("node --env-file=.env dist/server.js");
    expect(pkg.scripts.start).toBe("node --env-file=.env dist/server.js");
    expect(pkg.devDependencies["@wompikit/cli"]).toBeDefined();

    // tsconfig must emit what the dev script runs.
    const tsconfig = JSON.parse(readFileSync(join(resultDir, "tsconfig.json"), "utf8"));
    expect(tsconfig.compilerOptions.rootDir).toBe("src");
    expect(tsconfig.compilerOptions.outDir).toBe("dist");

    const readme = readFileSync(join(resultDir, "README.md"), "utf8");
    expect(readme).toContain("npm install");
    expect(readme).toContain("npm run build");
    expect(readme).toContain("npx wompikit test webhook");
  });

  it("scaffolds a node-script template properly", () => {
    const targetDir = join(tempDir, "my-script");

    const resultDir = scaffoldProject({
      projectName: targetDir,
      template: "node-script",
      packageManager: "pnpm",
    });

    expect(existsSync(resultDir)).toBe(true);
    expect(existsSync(join(resultDir, "src/index.ts"))).toBe(true);
    expect(existsSync(join(resultDir, ".gitignore"))).toBe(true);

    const scriptContent = readFileSync(join(resultDir, "src/index.ts"), "utf8");
    expect(scriptContent).toContain("paymentLinks.create");

    const pkg = JSON.parse(readFileSync(join(resultDir, "package.json"), "utf8"));
    expect(pkg.name).toBe("my-script");
    expect(pkg.devDependencies["@types/node"]).toBeDefined();
    expect(pkg.scripts.dev).toBe("node --env-file=.env dist/index.js");
    expect(pkg.scripts.start).toBe("node --env-file=.env dist/index.js");

    const tsconfig = JSON.parse(readFileSync(join(resultDir, "tsconfig.json"), "utf8"));
    expect(tsconfig.compilerOptions.rootDir).toBe("src");
    expect(tsconfig.compilerOptions.outDir).toBe("dist");
  });

  it("throws error if target directory already exists", () => {
    const targetDir = join(tempDir, "duplicate-dir");
    scaffoldProject({
      projectName: targetDir,
      template: "node-script",
    });

    expect(() => {
      scaffoldProject({
        projectName: targetDir,
        template: "node-script",
      });
    }).toThrow("ya existe");
  });

  it("scaffolds a local-linked project when local mode is enabled", () => {
    const targetDir = join(tempDir, "local-linked");
    const resultDir = scaffoldProject({
      projectName: targetDir,
      template: "nextjs-app",
      packageManager: "pnpm",
      local: true,
    });

    const pkg = JSON.parse(readFileSync(join(resultDir, "package.json"), "utf8"));
    expect(pkg.dependencies["@wompikit/core"]).toMatch(/^link:.*packages\/core$/);
    expect(pkg.dependencies["@wompikit/types"]).toMatch(/^link:.*packages\/types$/);
    expect(pkg.dependencies["@wompikit/webhooks"]).toMatch(/^link:.*packages\/webhooks$/);
    expect(pkg.devDependencies["@wompikit/cli"]).toMatch(/^link:.*packages\/cli$/);

    const workspaceYaml = readFileSync(join(resultDir, "pnpm-workspace.yaml"), "utf8");
    expect(workspaceYaml).toContain("overrides:");
    expect(workspaceYaml).toContain('"@wompikit/core": "link:');
    expect(workspaceYaml).toContain('"@wompikit/cli": "link:');
  });

  it("rejects local mode with a package manager other than pnpm", () => {
    const targetDir = join(tempDir, "local-npm");
    expect(() =>
      scaffoldProject({
        projectName: targetDir,
        template: "node-script",
        packageManager: "npm",
        local: true,
      })
    ).toThrow("--local");
  });

  describe("generated projects compile", () => {
    it("node-script compiles with tsc and produces the entrypoint", () => {
      const targetDir = join(tempDir, "compile-node-script");
      const resultDir = scaffoldProject({ projectName: targetDir, template: "node-script" });
      linkWorkspaceDependencies(resultDir);

      runTsc(resultDir);

      expect(existsSync(join(resultDir, "dist/index.js"))).toBe(true);
    }, 30_000);

    it("express-api compiles with tsc and produces the entrypoint", () => {
      const targetDir = join(tempDir, "compile-express");
      const resultDir = scaffoldProject({ projectName: targetDir, template: "express-api" });
      linkWorkspaceDependencies(resultDir);
      installExpressTypeStub(resultDir);

      runTsc(resultDir);

      expect(existsSync(join(resultDir, "dist/server.js"))).toBe(true);
    }, 30_000);

    it("nextjs-app passes tsc --noEmit", () => {
      const targetDir = join(tempDir, "compile-next");
      const resultDir = scaffoldProject({ projectName: targetDir, template: "nextjs-app" });
      linkWorkspaceDependencies(resultDir);
      linkPackage(
        resultDir,
        "@types/react",
        join(REPO_ROOT, "packages/react/node_modules/@types/react")
      );
      linkPackage(
        resultDir,
        "@types/react-dom",
        join(REPO_ROOT, "packages/react/node_modules/@types/react-dom")
      );

      runTsc(resultDir);

      // Next.js projects do not emit: the source route is the entrypoint.
      expect(existsSync(join(resultDir, "app/api/webhooks/route.ts"))).toBe(true);
      expect(existsSync(join(resultDir, "dist"))).toBe(false);
    }, 30_000);
  });
});
