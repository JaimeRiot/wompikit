---

title: CLI and create-wompikit
description: Generate projects with create-wompikit and use the CLI to diagnose credentials and test webhooks locally.
---

WompiKit separates project generation (`create-wompikit`) from developer tools (`wompikit`). This guide shows how to use both from a clone of the repository.

:::note
The packages are published on npm. Install the CLI with `pnpm add -D @wompikit/cli` and run it with `pnpm exec wompikit`, or use it without installing via `npx wompikit@latest`. The instructions below cover development from within the monorepo.
:::

## Prepare the monorepo

```bash
git clone https://github.com/JaimeRiot/wompikit.git
cd wompikit
pnpm install
pnpm build
```

`pnpm build` compiles the packages to `dist/`. Both the command-line tools and the local links consume them from there.

## Create a project with create-wompikit

```bash
node packages/create-wompikit/dist/index.js my-store --template nextjs-app --local
cd my-store
pnpm install
pnpm run dev
```

The `--local` option links `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks` and `@wompikit/cli` with `link:` to this monorepo checkout, and writes a `pnpm-workspace.yaml` with `overrides` so those packages resolve their internal dependencies. It requires `pnpm` and a previous `pnpm build` at the repository root; it does not work with `--pm npm` or `--pm yarn`. If you change code in the monorepo, run `pnpm build` again: the links point to the same directory and you do not need to reinstall.

For the published packages, omit `--local` and use `npx create-wompikit@latest my-store` or `pnpm create wompikit`.

### Templates

| Template      | What it includes                                                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `nextjs-app`  | Next.js App Router with the `POST /api/webhooks` route that verifies the signature and parses the event. Next.js loads `.env` automatically. |
| `express-api` | Express server with `GET /health`, `GET /account` and `POST /webhooks/wompi`. Scripts use `node --env-file=.env`.                            |
| `node-script` | TypeScript script that creates a payment link. Scripts use `node --env-file=.env`.                                                           |

Every generated project includes `.env` and `.env.example` with example values, `.gitignore` and a `README.md` with the next steps. With the example values you can test webhooks without real Wompi credentials.

### Test the generated project's webhook

In another terminal, inside the project:

```bash
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks --secret tu_webhook_secret_aqui
```

For the `express-api` template, the target is `http://localhost:3000/webhooks/wompi`. If Next.js shows another port because `3000` is in use, use the port printed in the console.

## The wompikit CLI

Depending on your context, invoke the CLI in one of these ways:

```bash
# From a clone of the monorepo
node packages/cli/dist/index.js <command>

# Inside a project generated with --local
pnpm exec wompikit <command>

# Once the package is published
npx wompikit <command>
```

The CLI automatically reads the `.env` file in the current directory. Variables already defined in the environment take precedence over the file.

### `doctor`

```bash
pnpm exec wompikit doctor
```

Checks that `WOMPI_CLIENT_ID`, `WOMPI_CLIENT_SECRET` and `WOMPI_WEBHOOK_SECRET` are defined, requests an OAuth token from `id.wompi.sv` to verify the credentials are valid, checks connectivity to `id.wompi.sv` and `api.wompi.sv`, and measures local clock drift. If credentials are missing or the token is rejected, it reports it and marks the setup as pending. It never prints secrets.

### `listen`

```bash
pnpm exec wompikit listen --port 4242 --forward-to http://localhost:3000/api/webhooks
```

Starts an HTTP receiver on `127.0.0.1:4242` (loopback only) and forwards each valid webhook to the given URL. If you pass `--secret` or define `WOMPI_WEBHOOK_SECRET` in the environment or `.env`, it rejects requests without `wompi_hash` or with an invalid signature with `400`; without a secret, it accepts any POST for local debugging. To receive real events from Wompi, expose the port through a tunnel (for example ngrok). `Monto` is shown in USD.

### `test webhook`

```bash
pnpm exec wompikit test webhook \
  --target http://localhost:3000/api/webhooks \
  --type transaction.approved
```

Sends a simulated event signed with HMAC-SHA256. The target is required. The secret comes from `--secret`, `WOMPI_WEBHOOK_SECRET` or the `.env` file in the current directory; if none is available, the command fails with a clear message instead of signing with a demo key. Supported types: `transaction.approved` (default), `transaction.declined` and any value starting with `recurring.` (for example `recurring.subscription_charged`).

### `replay`

```bash
pnpm exec wompikit replay tx_123 --target http://localhost:3000/api/webhooks
pnpm exec wompikit replay ./event.json --target http://localhost:3000/api/webhooks
```

Replays an event stored in a JSON file or generates a simulated event from the identifier. It uses the same secret rules as `test webhook`.

### `docs`

Prints the documentation URL. It does not open a browser.
