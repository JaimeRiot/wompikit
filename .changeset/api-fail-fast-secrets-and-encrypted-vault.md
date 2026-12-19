---

## "@wompikit/api": major

⚠️ BREAKING: the API now fails fast on missing secrets and encrypts the credentials vault at rest.

- **`JWT_SECRET` is required and has no fallback.** The hardcoded `wompikit-saas-jwt-secret-key-32chars` default is gone: a missing or weak (< 32 characters) secret aborts the boot (`src/index.ts`) and throws at first use (`signJwt`/`verifyJwt`). Set a strong secret before deploying (`openssl rand -base64 48`).
- **`WOMPIKIT_ENCRYPTION_KEY` is required.** 32 bytes as 64 hex characters or base64 (`openssl rand -hex 32`). The API refuses to start without it.
- **AES-256-GCM at rest for Wompi credentials.** `POST /v1/credentials` encrypts `apiKey` and `secretKey` with a random 96-bit nonce per record, stored as `enc:v1:<iv>:<auth-tag>:<ciphertext>`. Reads (`GET /v1/credentials`, the Wompi client factory and webhook HMAC verification) decrypt transparently.
- **Legacy plaintext rows keep working.** Values without the `enc:v1:` prefix are read tolerantly and reported with a `console.warn`; re-save them through `POST /v1/credentials` to migrate.
- New `apps/api/.env.example` and `apps/api/README.md` document the required environment.
