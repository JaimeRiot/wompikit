# @wompikit/billing

## 0.2.3

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/core@2.0.2
  - @wompikit/types@2.0.1
  - @wompikit/webhooks@1.1.2

## 0.2.2

### Patch Changes

- Updated dependencies [b2c2865]
- Updated dependencies [137332f]
  - @wompikit/core@2.0.1
  - @wompikit/webhooks@1.1.1

## 0.2.1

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
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
  - @wompikit/core@2.0.0
  - @wompikit/types@2.0.0
  - @wompikit/webhooks@1.1.0

## 0.2.0

### Minor Changes

- 05c62ff: ⚠️ BREAKING: align request bodies, verbs and response types with the real Wompi SV OpenAPI spec (`https://api.wompi.sv/swagger/v1/swagger.json`).

  ### @wompikit/core
  - `qr.create()` now sends `CrearTransaccionPagoQrDto` (`{ urlEnlacePago, datosAdicionales? }`) and returns `ResultadoTransaccionPagoQr`.
  - `qr.finalize(idTransaccion, body)` requires `FinalizarTransaccionPagoQrDto` (`resultadoTransaccion`, `fechaTransaccion`, optional `codigoAutorizacion`, `identificadorTransaccion`, `mensajeRespuesta`, `datosAdicionales`) and returns `TransaccionCompraOutputDto`.
  - `business.list()` was replaced by `business.get()` because `GET /Aplicativo` returns a single aplicativo; `business.get(id)` was renamed to `business.getById(id)`. Both return the spec `AplicativoOutputDto` shape.
  - `tapOnPhone.register(idAplicativo, { deviceId })`: the aplicativo travels in the path and the body is `EnrolarInputDTO`; `tapOnPhone.unregister(idAplicativo)` no longer sends a body.
  - `account.updateAddress(idCuenta, { idDepartamento, idMunicipio, urbanizacion, calle, local })` sends the flat `ActualizarDireccionInput` and returns `CuentaOutputDto`.
  - `mpos.addSignature({ idTransaccion, file })` uploads the signature as `multipart/form-data` (binary `file` field) and returns `{ urlFirma }`. The HTTP client now supports `FormData` bodies without overriding the multipart boundary.
  - `mpos.register(inputs[])` accepts an array of `RegistrarMposInput` (`{ mposId, friendlyName }`) and returns `RegistrarMposOutput[]`.
  - `mpos.request()` accepts `SolicitarMposDto` (`nombre`, `email`, `celular`, `direccionEntrega`, `idDepartamento`, `idMunicipio` plus optional fiscal fields) and returns `SolicitarMposOutput`.
  - `quickPay.create()` accepts `CrearTransaccionQuickPayDto` (`{ monto, configuracion?, datosAdicionales?, idExterno? }`) and returns `ResultadoTransaccionQuickPayOutputDto`.
  - `paymentLinks.activate()` / `paymentLinks.deactivate()` now use `PUT` (was `POST`) and return the spec `EnlacePagoOutputDto`.
  - `recurring.deactivate()` now calls `POST /EnlacePagoRecurrente/{id}` (no body) and returns `EnlacesPagoRecurrenteOutput`.

  ### @wompikit/types
  - Request/response types for the endpoints above now mirror the Wompi SV OpenAPI schemas. Types that matched no schema (`TapOnPhoneTerminal`) were removed and `UpdateAddressInput` now mirrors `ActualizarDireccionInput`.

  ### @wompikit/billing
  - `executeCharge()` no longer calls `quickPay.create()` (Quick-pay generates a QR, it cannot charge a stored token). It fails fast with the typed `BillingChargeUnsupportedError` (`code: "BILLING_CHARGE_UNSUPPORTED"`) without any API request. Public subscription/dunning contracts are unchanged. Billing redesign pending (P3).

### Patch Changes

- Updated dependencies [4b334e0]
- Updated dependencies [05c62ff]
- Updated dependencies [ba1f055]
  - @wompikit/core@1.0.0
  - @wompikit/types@1.0.0
  - @wompikit/webhooks@1.0.0
