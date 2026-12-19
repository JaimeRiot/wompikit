---

title: Installation
description: How to install and configure WompiKit in your Node.js, Next.js, Express, or TypeScript project.
---

WompiKit is designed as a modular architecture where you only install the packages you need.

## Core packages

| Package              | Purpose                                                                                                               | Size                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `@wompikit/core`     | Typed HTTP client, OAuth2 with single-flight, automatic retries, and Wompi SV resources.                              | ≈10 kB gzip (≈48 kB uncompressed)               |
| `@wompikit/types`    | Canonical TypeScript definitions for the public Wompi OpenAPI spec (48 HTTP calls to the API, 50 public SDK methods). | Types + `WompiErrorCode` (≈0.3 kB gzip runtime) |
| `@wompikit/webhooks` | Cryptographic webhook validator and discriminated event parser.                                                       | ≈2 kB gzip (≈6.4 kB uncompressed)               |
| `@wompikit/react`    | Card form, 3D Secure, payment status and React hooks.                                                                 | —                                               |
| `@wompikit/checkout` | Checkout with cart, coupons, shipping, taxes and confirmation.                                                        | —                                               |
| `@wompikit/cli`      | Developer CLI, diagnostics (`doctor`), and local event simulation.                                                    | Dev tool                                        |
| `create-wompikit`    | Project generator with `nextjs-app`, `express-api` and `node-script` templates.                                       | Quickstart CLI                                  |

:::note
Sizes are measured on the ESM build in `dist/` (default gzip level) and are approximate: they change with every release.
:::

---

## From the repository (available today)

The packages are not published on npm yet: `pnpm add @wompikit/core` and `npx create-wompikit` return 404. Until the first release, build the monorepo and link the packages with pnpm:

```bash
git clone https://github.com/JaimeRiot/wompikit.git
cd wompikit
pnpm install
pnpm build
node packages/create-wompikit/dist/index.js my-store --template nextjs-app --local
cd my-store
pnpm install
```

`--local` writes the dependencies as `link:` to `packages/*` and a `pnpm-workspace.yaml` with `overrides` so they resolve their internal dependencies. It requires pnpm and a previous `pnpm build`. See [CLI and create-wompikit](/en/guides/cli) for templates and commands.

If you already have a project, link the packages you use with `link:` in `package.json` and add the same entries to `overrides` in `pnpm-workspace.yaml`, just like `create-wompikit --local` does:

```yaml
overrides:
  "@wompikit/core": "link:/path/to/wompikit/packages/core"
  "@wompikit/types": "link:/path/to/wompikit/packages/types"
  "@wompikit/webhooks": "link:/path/to/wompikit/packages/webhooks"
```

Also add `@wompikit/react` and `@wompikit/checkout` if you use the UI layer, and `@wompikit/cli` as a dev dependency.

---

## Once the packages are published on npm

```bash
# With pnpm (recommended)
pnpm add @wompikit/core @wompikit/types @wompikit/webhooks
pnpm add -D @wompikit/cli

# With npm
npm install @wompikit/core @wompikit/types @wompikit/webhooks
npm install --save-dev @wompikit/cli
```

For the UI layer add `@wompikit/react` and `@wompikit/checkout`. The project generator will be `npx create-wompikit my-store` or `pnpm create wompikit`.

---

## Environment requirements

- **Node.js**: `^22.12.0`, `^24.0.0` or `>=26.0.0` (the same range the monorepo declares in `engines`). Node.js 22 LTS recommended.
- **pnpm**: `11.25.0` (`corepack enable && corepack prepare pnpm@11.25.0 --activate`) for the monorepo and for `--local`.
- **TypeScript**: version 5.0 or higher recommended for strict discriminated unions support.

---

## Environment variables

Create a `.env` file in your project root with your credentials obtained from the Wompi El Salvador merchant portal ([https://wompi.sv](https://wompi.sv)):

```ini
# Wompi El Salvador API credentials (application APP ID and API Secret)
WOMPI_CLIENT_ID="your_app_id_here"
WOMPI_CLIENT_SECRET="your_api_secret_here"

# Key used to validate webhook signatures (use the same API Secret)
WOMPI_WEBHOOK_SECRET="your_api_secret_here"
```

The region is set in code with `new WompiClient({ region: "sv" })`; the SDK does not read `WOMPI_REGION` from `.env`. Generated templates include that variable because their example code reads it and passes it to the client.

:::tip
In a project generated with `create-wompikit`, run `pnpm exec wompikit doctor` to read `.env`, verify the credentials are valid by requesting an OAuth token, and check connectivity and clock drift. Express and Node templates load `.env` with `node --env-file=.env`; Next.js does it automatically.
:::
