---

## "create-wompikit": minor

Scaffold fixes for local onboarding:

- New `--local` flag links `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks` and `@wompikit/cli` to a compiled monorepo checkout with `link:` plus `pnpm-workspace.yaml` overrides, so generated projects can be installed before the packages are published on npm.
- `express-api` and `node-script` scripts run with `node --env-file=.env`, so credentials in `.env` are actually loaded (Next.js already did this).
- Generated projects include `@wompikit/cli` as a dev dependency, document the `wompikit test webhook` step in their README, and the Next.js tsconfig includes `allowJs` to avoid Next rewriting it on first run.
