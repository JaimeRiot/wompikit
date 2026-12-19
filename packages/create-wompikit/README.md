# create-wompikit

Interactive scaffolding CLI tool to kickstart Wompi payment integration projects.

## Usage

```bash
# From a compiled clone of the monorepo (packages are not on npm yet)
pnpm install && pnpm build
node packages/create-wompikit/dist/index.js mi-proyecto-pagos --template nextjs-app --local

# Once published on npm
npm create wompikit@latest
pnpm create wompikit
npx create-wompikit mi-proyecto-pagos
```

`--local` links `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks` and `@wompikit/cli` to the local monorepo packages with `link:` and writes a `pnpm-workspace.yaml` with the matching `overrides`. It requires pnpm and a previous `pnpm build` at the repository root.

## Available templates

- `nextjs-app`: Next.js App Router with a webhook route handler (`POST /api/webhooks`); Next.js loads `.env` automatically.
- `express-api`: Node.js Express REST API with `@wompikit/core`, signature verification and `node --env-file=.env` scripts.
- `node-script`: TypeScript script for payment link creation that loads `.env` with `node --env-file=.env`.

Every template includes `.env`/`.env.example` with example values, `.gitignore`, a README with the next steps, and `@wompikit/cli` as a dev dependency so `pnpm exec wompikit test webhook ...` works right away.

## License

MIT
