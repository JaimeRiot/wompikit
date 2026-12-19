# @wompikit/billing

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
