# @wompikit/core

## 1.0.0

### Major Changes

- 4b334e0: BREAKING: remove the no-op `sandbox` option from `WompiClientConfig`.

  Wompi Central America has no sandbox host, so the flag never changed the endpoints or credentials the client used.

  ### @wompikit/core
  - `WompiClientConfig.sandbox` was removed. Every region is served by a single production API (e.g. `https://api.wompi.sv`) and development mode is a per-business toggle configured in the merchant panel (`https://panel.wompi.sv`).
  - To detect development mode, read the real flags on API responses instead of configuring a local switch: `estaProductivo` on `AplicativoOutputDto` (`business.get()`) and on payment links, and `esReal` on `TransaccionCompraOutputDto` / `ResultadoTransaccionQuickPayOutputDto`.
  - Migration: delete `sandbox: true | false` from your client config. No replacement is needed — the same credentials and endpoints serve both modes. While testing, the only rejection lever is CVV `111` on regular card payments (it does not apply to 3DS).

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

- ba1f055: ⚠️ BREAKING: add the missing Wompi SV endpoints and unify every legacy model with its OpenAPI output DTO (`https://api.wompi.sv/swagger/v1/swagger.json`).

  ### @wompikit/core
  - `transactions.create3DS(input)` now mirrors `CrearTransaccion3dsDto`: flat billing fields (`nombre`, `apellido`, `email`, `telefono`, `direccion`, `ciudad`, `idPais`, `idRegion`, `codigoPostal`), `monto`, `urlRedirect` and exactly one of `tarjetaCreditoDebido` / `datosTarjetaTokenizada` (the legacy `redireccion3Ds.urlRedirect` is gone). It returns `Create3DSTransactionOutput`, which exposes `urlCompletarPago3Ds`.
  - `transactions.create(input)` accepts the spec `CrearTransaccionCompraDto` (nested `tarjetaCreditoDebido`, required `emailCliente`/`nombreCliente`, numeric `formaPago`) and returns `CreateTransactionOutput`.
  - `transactions.get(id)` returns `TransactionDetail` (`DetalleTransaccionCompraOutputDto`) and `transactions.list()` returns `PagedResult<TransactionOutput>`; the list query now sends `PaginaActual`/`CantidadPorPagina`.
  - New `transactions.createTokenized(input)` (`POST /TransaccionCompra/TokenizadaSin3Ds`) and `transactions.createVisaDirect(input)` / `transactions.cancelVisaDirect(id, input)` (`POST /TransaccionCompra/visa-direct` and `PUT .../{idTransaccion}/anular`). VISA Direct requires enablement by Wompi support.
  - New `tokenization.list()` (`GET /Tokenizacion`) and `tokenization.delete(tokenId)` (`DELETE /Tokenizacion/{tokenId}`); `tokenization.create()` returns `TokenizeCardOutput` (`token`, `tarjetaEnmascarada`).
  - New `mpos.sendReceipt({ idTransaccion, email })` (`POST /TransaccionCompra/Mpos/{idTransaccion}/enviar-comprobante`).
  - Spec-aligned returns: `paymentLinks.create()` → `CreatePaymentLinkOutput`, `paymentLinks.list()` → `PagedResult<PaymentLinkOutput>`, `paymentLinks.get/update/activate/deactivate()` → `PaymentLinkOutput`; `recurring.create()` → `CreateRecurringLinkOutput`, `recurring.list()` → `PagedResult<RecurringLinkOutput>`, `recurring.get/update/deactivate()` → `RecurringLinkOutput`, `recurring.subscribers()` → `SubscriptionOutput[]`; `account.get()` → `CuentaOutputDto`; `mpos.list()` → `WompiMposOutput[]`; `mpos.createTransaction()`/`createBanda()` now send `tlv`/`posId`/`tipoTransaccion` and `tarjetaBan`/`llaveTarjetaBan` and return `MposTransactionOutput`/`MposBandaTransactionOutput`.

  ### @wompikit/types
  - Removed the legacy models `PaymentLink`, `RecurringLink`, `Account`, `AccountAddress`, `MposDevice`, `Transaction`, `CardToken`, `Subscriber` and the `PaginatedResponse<T>` wrapper; use `PaymentLinkOutput`, `RecurringLinkOutput`, `CuentaOutputDto`, `WompiMposOutput`, `TransactionDetail`, `TokenizeCardOutput`, `SubscriptionOutput` and `PagedResult<T>`.
  - `ResultadoTransaccion` (string union) and `FormaPago` (string union) are now documented as webhook/UI-level values; API responses use `ResultadoTransaccionCode` (`0` = ExitosaAprobada, `1` = ExitosaDeclinada, `2` = Fallida) and `FormaPagoCode`.
  - `WompiWebhookPayload` nested objects now mirror the raw payload Wompi sends: `Aplicativo` (`Id`/`Nombre`/`Url`), `EnlacePago` (`Id`/`IdentificadorEnlaceComercio`/`NombreProducto`) and `cliente` (`Nombre`/`Email`).
  - `PaymentReceipt` and `PaymentLinkImageResponse` stay as-is: the spec declares no response schema for the receipt and image endpoints.

  ### @wompikit/react
  - `useWompiCard().tokenize()`, `WompiCardForm.onSuccess` and `useWompiCard` now use `TokenizeCardOutput` (`token`, `tarjetaEnmascarada`) instead of `CardToken`.
  - `usePaymentLink()` exposes `link: PaymentLinkOutput | null`; `createLink()` returns `CreatePaymentLinkOutput` and no longer overwrites `link` (the create endpoint does not return the full link).
  - `useTransactionStatus()`, `WompiStatus` and `WompiRedirectHandler` now use `TransactionDetail`; the numeric `resultadoTransaccion` is mapped to the string status using Wompi's documented `0/1/2` values.

  ### @wompikit/checkout
  - `WompiCheckoutProps.onProcessPayment` receives `TokenizeCardOutput`, and the confirmation card last-four digits are derived from `tarjetaEnmascarada`.

  ### @wompikit/webhooks
  - The re-exported `WompiWebhookPayload`/`ParsedWebhookEvent` types now carry the raw nested payload shapes described above; `parseWebhook` classification logic is unchanged.

### Patch Changes

- Updated dependencies [05c62ff]
- Updated dependencies [ba1f055]
  - @wompikit/types@1.0.0
