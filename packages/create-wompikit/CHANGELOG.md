# create-wompikit

## 0.2.2

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.

## 0.2.1

### Patch Changes

- 33faf6e: Scaffolded projects now depend on versions that actually exist on npm: `@wompikit/core@^2.0.0`, `@wompikit/types@^2.0.0`, `@wompikit/webhooks@^1.1.0` and `@wompikit/cli@^0.2.0`.

## 0.2.0

### Minor Changes

- dbc1836: Scaffold fixes for local onboarding:
  - New `--local` flag links `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks` and `@wompikit/cli` to a compiled monorepo checkout with `link:` plus `pnpm-workspace.yaml` overrides, so generated projects can be installed before the packages are published on npm.
  - `express-api` and `node-script` scripts run with `node --env-file=.env`, so credentials in `.env` are actually loaded (Next.js already did this).
  - Generated projects include `@wompikit/cli` as a dev dependency, document the `wompikit test webhook` step in their README, and the Next.js tsconfig includes `allowJs` to avoid Next rewriting it on first run.

### Patch Changes

- dbc1836: Scaffolded projects now depend on `@wompikit/core@^1.0.0`, `@wompikit/types@^1.0.0` and `@wompikit/webhooks@^1.0.0` (they were pinned to the stale `^0.1.0` range even though the published packages are on 1.x).
- dbc1836: Scaffolded projects now actually compile and run:
  - **Coherent TypeScript output.** The Node templates (`express-api`, `node-script`) use `rootDir: "src"` / `outDir: "dist"`, so `tsc` produces exactly the `dist/index.js` / `dist/server.js` that the generated `dev`/`start` scripts execute (before, `tsc` emitted the entry next to the source and `node dist/index.js` failed).
  - **Real Express template.** `express-api` now depends on `express` (plus `@types/express`) and generates a working server with `GET /health`, `GET /account` and a signature-verifying `POST /webhooks/wompi`, instead of a script that only logged a message.
  - **Working Next.js template.** `nextjs-app` declares `next`/`react`/`react-dom` (+ types) and generates `app/layout.tsx` and `app/page.tsx`, so `next dev`/`next build` have what they need.
  - **Package name from the directory basename** (`basename(targetDir)`), never the raw path.
  - Generated projects include a `.gitignore` (`.env`, `node_modules`, `dist`, `.next`) and `@types/node` in `devDependencies`.
  - The README and the CLI's "next steps" output now include the `build` step required by the Node templates.
- dbc1836: Package metadata cleanup: correct `sideEffects` flags, drop unused dependencies, and declare the test runner explicitly.
  - **`sideEffects` is now declared on every package**: `false` for the libraries with no side-effectful imports, and `["**/*.css"]` for `@wompikit/react` and `@wompikit/checkout`, whose stylesheets consumers import through `./styles/*` (a plain `false` would let bundlers tree-shake the CSS import away).
  - **Removed unused dependencies** (verified with an import grep across `src/` and `test/`): `@wompikit/types` from `@wompikit/analytics` and `@wompikit/dte`, `zod` from `@wompikit/fraud-rules` and `@wompikit/whatsapp`, `nanoid` from `@wompikit/dte`, and `msw` from `@wompikit/core`.
  - **`vitest` is now declared** in `@wompikit/core`, `@wompikit/cli`, `create-wompikit`, `@wompikit/types` and `@wompikit/webhooks` (their `test` scripts used it without declaring it), and all packages now pin the same major (`^5.0.1`; `@wompikit/dte`, `@wompikit/fraud-rules` and `@wompikit/whatsapp` were on `^3.0.7`).
  - `@wompikit/types`' test suite now asserts the real contract instead of self-referential literals: the canonical `WompiErrorCode` map at runtime and the published type surface with `expectTypeOf`, which is checked by `tsc --noEmit`.
