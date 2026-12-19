# @wompikit/api

Multi-tenant backend for WompiKit Cloud (Hono + Drizzle ORM + SQLite). It exposes the
`/v1/*` REST API used by the merchant dashboard: authentication, Wompi credentials vault,
payment links, transactions, webhook ingestion, analytics and billing.

> This is the backend service. `apps/cloud` is a **demo UI** with example data and does not
> call this API yet.

## Requirements

- Node.js `^22.12.0`, `^24.0.0` or `>=26.0.0`
- `pnpm install` from the monorepo root

## Environment variables

Copy `.env.example` to `.env` and set at least the three required secrets:

| Variable                      | Required | Description                                                                                                                                                         |
| ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`                  | yes      | Signs/verifies session JWTs (HS256). **At least 32 characters.** The API refuses to start without it.                                                               |
| `WOMPIKIT_ENCRYPTION_KEY`     | yes      | AES-256-GCM key for the credentials vault. **32 bytes as 64 hex chars or base64 (44 chars).** No fallback.                                                          |
| `PORTAL_SECRET`               | yes      | Signs customer-portal session tokens. **At least 32 characters.** No fallback: without it the portal routes fail fast instead of signing with a well-known default. |
| `PORTAL_RETURN_URL_ALLOWLIST` | no       | Comma-separated hostnames accepted as the portal `returnUrl`. When empty, any absolute `https://` URL is allowed.                                                   |
| `TRUSTED_PROXY_HOPS`          | no       | Number of trusted reverse proxies in front of the API. Defaults to `0` (directly exposed): proxy headers are ignored for rate limiting. See below.                  |
| `DATABASE_PATH`               | no       | SQLite file path. Defaults to `:memory:` (ephemeral).                                                                                                               |
| `PORT`                        | no       | HTTP port. Defaults to `4000`.                                                                                                                                      |

### Client IP behind a proxy

`X-Forwarded-For` and `X-Real-IP` can be set by anyone, so the login rate limiter ignores them unless
`TRUSTED_PROXY_HOPS` declares how many proxies sit in front of the process:

- `0` (default): the TCP socket address is used. A client cannot bypass the limiter by rotating the
  header, and it cannot lock a specific account out by omitting it.
- `N > 0`: the client IP is the Nth entry counted from the right of `X-Forwarded-For` (the values the
  trusted proxies appended). Set this **only** when every request necessarily reaches the API through
  those proxies (the app port must not be publicly reachable); otherwise the header is spoofable
  again.

A second, IP-independent bucket limits failed logins per email address, so a distributed attempt that
rotates IPs still hits a limit.

Generate the secrets with:

```bash
openssl rand -base64 48   # JWT_SECRET and PORTAL_SECRET
openssl rand -hex 32      # WOMPIKIT_ENCRYPTION_KEY
```

### Fail-fast configuration

There are no insecure defaults: `JWT_SECRET`, `WOMPIKIT_ENCRYPTION_KEY` and `PORTAL_SECRET` have no
fallback values. If any of them is missing or malformed the process exits at boot with a clear
message (`src/index.ts`), and the same validation throws at first use (`src/utils/auth.ts`,
`src/utils/encryption.ts`, `src/utils/portal.ts`). In particular, portal session tokens can never be
signed with a well-known default secret.

## Credential storage

`POST /v1/credentials` encrypts `apiKey` and `secretKey` with **AES-256-GCM** before writing to
SQLite. Each record gets a random 96-bit nonce and the stored value uses the format
`enc:v1:<iv-b64>:<auth-tag-b64>:<ciphertext-b64>`. Reads (`GET /v1/credentials`, the Wompi client
factory and webhook signature verification) decrypt transparently.

Rows written by older versions are stored in plaintext: they are still read (with a
`console.warn` reporting the legacy row) and get encrypted the next time they are saved through
`POST /v1/credentials`. Re-save credentials after upgrading to migrate them.

There is **one row per tenant and region**: `wompi_credentials` carries a
`UNIQUE(tenant_id, region)` index (created at boot for fresh and legacy databases) and
`POST /v1/credentials` performs a single-statement upsert, so concurrent saves cannot leave two
active credential rows. Databases that already contain duplicates are not modified automatically —
the boot log reports it and `migrations/0001_wompi_credentials_unique_tenant_region.sql` is provided
to rebuild the table (it keeps the most recently updated row and preserves the rest in a backup
table). Review and run it by hand.

## Webhook destinations

`POST /v1/webhooks` returns the destination `secret` **once**, in the creation response, so the
caller can store it. It is encrypted at rest with the same AES-256-GCM format as the credentials and
is never returned by `GET /v1/webhooks` or any other read.

Rows created before this behavior hold the secret in plaintext. They keep working (nothing reads the
secret for delivery yet); run `scripts/encrypt-webhook-secrets.ts` to migrate them:

```bash
DATABASE_PATH=./wompikit.db WOMPIKIT_ENCRYPTION_KEY=<key> pnpm tsx scripts/encrypt-webhook-secrets.ts          # dry run
DATABASE_PATH=./wompikit.db WOMPIKIT_ENCRYPTION_KEY=<key> pnpm tsx scripts/encrypt-webhook-secrets.ts --apply  # writes
```

The webhook fan-out (`POST /v1/webhooks/ingest/:tenantId`) verifies the incoming HMAC against the
tenant's active credentials. With `?region=<sv|gt|pa>` only that region's credential is accepted;
without it the candidates are tried in a deterministic order (El Salvador first), so a payload is
never validated with another region's secret. Delivery is capped at 10 active endpoints per tenant
(`MAX_FANOUT_ENDPOINTS`), enforced both when an endpoint is created and at fan-out time.

## Scripts

```bash
pnpm dev        # tsx watch src/index.ts
pnpm build      # tsup (dist/)
pnpm start      # node dist/index.js
pnpm test       # vitest run
pnpm typecheck  # tsc --noEmit
```

Tests provide their own `JWT_SECRET` and `WOMPIKIT_ENCRYPTION_KEY` through `vitest.config.ts`;
no real Wompi API calls are made.

## License

MIT
