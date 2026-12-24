# @wompikit/cli

## 0.2.2

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/core@2.0.2
  - @wompikit/types@2.0.1
  - @wompikit/webhooks@1.1.2

## 0.2.1

### Patch Changes

- Updated dependencies [b2c2865]
- Updated dependencies [137332f]
  - @wompikit/core@2.0.1
  - @wompikit/webhooks@1.1.1

## 0.2.0

### Minor Changes

- dbc1836: CLI onboarding fixes:
  - `wompikit doctor` reads `.env` from the current directory (real environment variables take precedence), validates the credentials by requesting an OAuth token, and reports the setup as pending when they are missing or rejected.
  - `wompikit test webhook` and `wompikit replay` read `WOMPI_WEBHOOK_SECRET` from the environment or `.env` and fail with a clear message when no secret is available, instead of silently signing with `test_secret_12345`. `wompikit listen` also reads the secret from `.env`.
  - Removed the incomplete `wompikit init` command; project generation lives in `create-wompikit`.

### Patch Changes

- dbc1836: `wompikit listen` hardening (audit findings: listener crash + LAN bind):
  - **No more crashes on incomplete payloads.** The payload is structurally validated before it is formatted or parsed: `Monto` is optional but must be a finite number in USD when present, and the required string fields (`IdTransaccion`, `ResultadoTransaccion`, `ModuloUtilizado`, `FechaTransaccion`) are checked. Invalid payloads now get `400 Invalid webhook payload` (with the list of issues) instead of an uncaught `TypeError` that killed the process. The whole handler is wrapped in a last-resort `try/catch` that always answers the request.
  - **Loopback bind.** The server now listens on `127.0.0.1` instead of every interface, so the dev listener (which has no authentication when no secret is configured) is no longer reachable from the LAN.
  - **1 MiB body limit.** Oversized bodies are rejected with `413 Payload Too Large` and the buffered chunks are released; the limit is configurable through the new optional `maxBodyBytes` option.
  - Simulated payloads from `wompikit test webhook` and `wompikit replay` now use USD amounts (`39.99`, `50.0`) instead of cent-like values (`3999`, `5000`), matching the real Wompi webhook convention and the documented `Monto` unit.
- dbc1836: `wompikit listen`: display the webhook `Monto` in USD instead of dividing it by 100 (a real `2.5` payment showed as `$0.03`), and reject POSTs that omit the `wompi_hash` header with `400 Missing wompi_hash signature` when a secret is configured. Without a secret, the listener keeps accepting payloads unverified in development mode, now with an explicit warning.
- dbc1836: `wompikit --version` now reads the version from `package.json` at runtime instead of a hardcoded `0.1.0` literal (it was already stale: the package is on 0.1.1). The CLI test asserts the value against `package.json` so the two can no longer drift.
- dbc1836: Package metadata cleanup: correct `sideEffects` flags, drop unused dependencies, and declare the test runner explicitly.
  - **`sideEffects` is now declared on every package**: `false` for the libraries with no side-effectful imports, and `["**/*.css"]` for `@wompikit/react` and `@wompikit/checkout`, whose stylesheets consumers import through `./styles/*` (a plain `false` would let bundlers tree-shake the CSS import away).
  - **Removed unused dependencies** (verified with an import grep across `src/` and `test/`): `@wompikit/types` from `@wompikit/analytics` and `@wompikit/dte`, `zod` from `@wompikit/fraud-rules` and `@wompikit/whatsapp`, `nanoid` from `@wompikit/dte`, and `msw` from `@wompikit/core`.
  - **`vitest` is now declared** in `@wompikit/core`, `@wompikit/cli`, `create-wompikit`, `@wompikit/types` and `@wompikit/webhooks` (their `test` scripts used it without declaring it), and all packages now pin the same major (`^5.0.1`; `@wompikit/dte`, `@wompikit/fraud-rules` and `@wompikit/whatsapp` were on `^3.0.7`).
  - `@wompikit/types`' test suite now asserts the real contract instead of self-referential literals: the canonical `WompiErrorCode` map at runtime and the published type surface with `expectTypeOf`, which is checked by `tsc --noEmit`.
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
  - @wompikit/core@2.0.0
  - @wompikit/types@2.0.0
  - @wompikit/webhooks@1.1.0

## 0.1.1

### Patch Changes

- Updated dependencies [4b334e0]
- Updated dependencies [05c62ff]
- Updated dependencies [ba1f055]
  - @wompikit/core@1.0.0
  - @wompikit/types@1.0.0
  - @wompikit/webhooks@1.0.0
