# @wompikit/cloud — Demo UI

> **This app is a demonstration UI, not a functional SaaS.** Every screen renders example data.
> It does not call `apps/api`, does not process payments, does not store credentials and does not
> persist anything. A persistent `DEMO` banner is rendered in the root layout so it cannot be
> mistaken for a live product.

Next.js dashboard demo for the WompiKit Cloud concept: merchant overview, payment links,
transactions, saved (tokenized) cards, subscriptions, reconciliation and credentials.

## Run it

```bash
pnpm --filter @wompikit/cloud dev     # http://localhost:3003
pnpm --filter @wompikit/cloud build
```

No environment variables are required: there is no API client and no `fetch` in the app.

## What is real vs. simulated

| Area                            | Status                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| All page data                   | Example fixtures in the page components (`src/app/**/page.tsx`).                           |
| "Probar conexión" (credentials) | `setTimeout` that simulates an OAuth ping. Nothing is sent to Wompi.                       |
| Save credentials                | Inline demo notice only. Nothing is stored.                                                |
| Saved cards                     | Example tokenized cards. Removing one only updates local state.                            |
| Credential encryption           | Implemented in the **backend** (`apps/api`): AES-256-GCM at rest. This UI does not use it. |
| Region/environment toggles      | Local React state only.                                                                    |

The real backend lives in [`apps/api`](../api) and is not wired to this app.

## Scripts

```bash
pnpm dev        # next dev --port 3003
pnpm build      # next build
pnpm start      # next start --port 3003
pnpm typecheck  # tsc --noEmit
```

## License

MIT
