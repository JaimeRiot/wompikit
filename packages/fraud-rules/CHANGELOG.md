# @wompikit/fraud-rules

## 0.1.4

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/types@2.0.1

## 0.1.3

### Patch Changes

- fcf042a: Corrección del conteo de `VelocityTracker` cuando las marcas de tiempo llegan desordenadas (#30).
  - **`VelocityTracker.count()` evalúa todos los eventos de la clave.** El recorrido anterior se detenía en el primer timestamp fuera de la ventana asumiendo orden cronológico; con marcas desordenadas (por ejemplo, un evento reciente seguido de uno anterior dentro de la ventana) el conteo se interrumpía antes de tiempo. Ahora se recorre la lista completa y se cuenta cada evento con `timestamp >= threshold`, conservando el límite inclusivo de la ventana.
  - **`isExceeded()` y las reglas de velocidad usan el conteo corregido.** Se añade una prueba de regresión con inserciones fuera de orden que cubre `count()` e `isExceeded()`.

## 0.1.2

### Patch Changes

- dbc1836: Package metadata cleanup: correct `sideEffects` flags, drop unused dependencies, and declare the test runner explicitly.
  - **`sideEffects` is now declared on every package**: `false` for the libraries with no side-effectful imports, and `["**/*.css"]` for `@wompikit/react` and `@wompikit/checkout`, whose stylesheets consumers import through `./styles/*` (a plain `false` would let bundlers tree-shake the CSS import away).
  - **Removed unused dependencies** (verified with an import grep across `src/` and `test/`): `@wompikit/types` from `@wompikit/analytics` and `@wompikit/dte`, `zod` from `@wompikit/fraud-rules` and `@wompikit/whatsapp`, `nanoid` from `@wompikit/dte`, and `msw` from `@wompikit/core`.
  - **`vitest` is now declared** in `@wompikit/core`, `@wompikit/cli`, `create-wompikit`, `@wompikit/types` and `@wompikit/webhooks` (their `test` scripts used it without declaring it), and all packages now pin the same major (`^5.0.1`; `@wompikit/dte`, `@wompikit/fraud-rules` and `@wompikit/whatsapp` were on `^3.0.7`).
  - `@wompikit/types`' test suite now asserts the real contract instead of self-referential literals: the canonical `WompiErrorCode` map at runtime and the published type surface with `expectTypeOf`, which is checked by `tsc --noEmit`.
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
  - @wompikit/types@2.0.0

## 0.1.1

### Patch Changes

- Updated dependencies [05c62ff]
- Updated dependencies [ba1f055]
  - @wompikit/types@1.0.0
