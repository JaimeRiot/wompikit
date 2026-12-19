---

## "create-wompikit": patch

Scaffolded projects now actually compile and run:

- **Coherent TypeScript output.** The Node templates (`express-api`, `node-script`) use `rootDir: "src"` / `outDir: "dist"`, so `tsc` produces exactly the `dist/index.js` / `dist/server.js` that the generated `dev`/`start` scripts execute (before, `tsc` emitted the entry next to the source and `node dist/index.js` failed).
- **Real Express template.** `express-api` now depends on `express` (plus `@types/express`) and generates a working server with `GET /health`, `GET /account` and a signature-verifying `POST /webhooks/wompi`, instead of a script that only logged a message.
- **Working Next.js template.** `nextjs-app` declares `next`/`react`/`react-dom` (+ types) and generates `app/layout.tsx` and `app/page.tsx`, so `next dev`/`next build` have what they need.
- **Package name from the directory basename** (`basename(targetDir)`), never the raw path.
- Generated projects include a `.gitignore` (`.env`, `node_modules`, `dist`, `.next`) and `@types/node` in `devDependencies`.
- The README and the CLI's "next steps" output now include the `build` step required by the Node templates.
