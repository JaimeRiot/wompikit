# @wompikit/core

## 2.0.2

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/types@2.0.1

## 2.0.1

### Patch Changes

- b2c2865: Correcciones de ciclo de vida HTTP en `HttpClient` (#22, #23, #24).
  - **Una señal ya abortada rechaza la petición sin enviarla.** `HttpClient.request()` comprueba `signal.aborted` antes de pedir el token, de nuevo al obtenerlo y antes de invocar `fetch`; lanza `WompiError` (`WOMPIKIT_NETWORK_ERROR`, mensaje `Request aborted by the caller: …`) y conserva `signal.reason` como causa. Un aborto durante la espera del token OAuth2 tampoco llega a enviar la petición.
  - **El listener de `abort` se retira siempre.** Cada intento elimina el listener que registra sobre la señal externa en un `finally` que cubre éxito, error, timeout, reintento y refresco de token. Reutilizar una misma señal entre peticiones ya no acumula listeners ni dispara `MaxListenersExceededWarning`.
  - **`timeoutMs` cubre también la lectura del cuerpo.** El temporizador se limpia al terminar de leer la respuesta (cuerpo correcto o cuerpo de error), no al recibir las cabeceras, y aborta el stream pendiente al vencer el plazo. Un `GET` que vence durante la lectura se reintenta según `RetryConfig`; las escrituras no se reintentan y un aborto del llamador nunca se reintenta.

## 2.0.0

### Major Changes

- dbc1836: ⚠️ BREAKING: fix the bugs surfaced by the E2E smoke test against the real Wompi SV API (`https://api.wompi.sv`, 2026-09-27).

  ### @wompikit/core
  - **Payment links use `monto` in USD (was `precio` in cents).** `paymentLinks.create()`/`update()` now mirror the real `CrearEnlaceDto`/`EditarEnlaceDto`: the amount is `monto` (USD, minimum `0.01`; `null` lets the payer choose) and the product/redirect/validity data is nested under `infoProducto`, `configuracion`, `vigencia` and `limitesDeUso`. Wompi ignores unknown JSON fields, so every link created with `precio` silently ended up with `monto: null`. `paymentLinks.update()` requires `nombreProducto` and `identificadorEnlaceComercio`: a partial body is rejected by the API with `400` (verified 2026-09-27).
  - **Recurring payment links use `monto` in USD and `nombre` (was `precio` in cents and `nombreProducto`).** `recurring.create()`/`update()` now mirror the real `CrearEnlacePagoRecurrenteDto`/`EditarEnlacePagoRecurrenteDto`: create requires `nombre`, `monto` (USD) and `diaDePago` (1–31); update requires `nombre` and `monto`. `idAplicativo` and `descripcionProducto` are the only optional fields; the legacy `precio`, `nombreProducto`, `urlRedirect`, `imagenProductoUrl`, `identificadorEnlaceComercio` and `fechaVencimiento` keys were silently ignored by Wompi. `recurring.update()` now validates its body (it previously forwarded it untouched).
  - **Strict payload validation for payment-link and recurring-link creation.** Both zod schemas are `.strict()`, so a residual `precio` (or any unknown field) now fails client-side with `WompiError.validation` instead of being stripped and silently ignored by Wompi.
  - **`transactions.createTokenized()` now requires `cvv`.** The published `CrearTransaccionTokenizadaSin3DsDto` does not declare it, but Wompi's docs require it and the live API processes it; the SDK used to strip it from the payload. A tokenized charge without `cvv` now fails client-side validation instead of being sent without it.
  - **Default timeout raised from 30s to 60s.** `POST /Tokenizacion` was measured at ~31s against the real API, so the old default aborted requests mid-flight.
  - **Writes are no longer retried automatically.** Wompi implements no server-side idempotency (it ignores `Idempotency-Key`), so a timed-out `POST` that was retried created a duplicate (a second card token). Retries now default to `GET` only (`RetryConfig.retryableMethods`), a caller-initiated abort is never retried, and timeout errors explain that the request may still have been processed server-side. Widen `retryableMethods` only for endpoints you know are safe to repeat.
  - `WompiError.authFailed()` accepts the real token-endpoint status instead of hardcoding `401` (Wompi answers `400` for bad credentials), and `AuthManager` forwards it.

  ### @wompikit/types
  - `CreatePaymentLinkInput` / `UpdatePaymentLinkInput`: removed `precio`, `descripcionProducto`, `urlRedirect`, `imagenProductoUrl`, `cantidadDisponible`, `fechaVencimiento` and `diaDePago`; added `monto` (USD), `idAplicativo`, `formaPago`, `cantidadMaximaCuotas`, `infoProducto`, `configuracion`, `vigencia`, `limitesDeUso`, `datosAdicionales` and `idGrupoTarjetas`. `UpdatePaymentLinkInput` requires `nombreProducto` and `identificadorEnlaceComercio` (the API rejects a partial update body); `PaymentLinkOutput.nombreEnlace` carries that identifier.
  - `CreateRecurringLinkInput` / `UpdateRecurringLinkInput`: removed `precio`, `nombreProducto`, `urlRedirect`, `imagenProductoUrl`, `identificadorEnlaceComercio` and `fechaVencimiento`; added `nombre`, `monto` (USD), `idAplicativo` and `descripcionProducto`. `nombre` and `monto` are required on update, as the spec declares.
  - `CreateTokenizedTransactionInput`: `cvv` is now a required field.
  - `CardTokenOutput` (GET `/Tokenizacion`) now models what the API actually returns: `{ tokenId, providerId, tarjetaEnmascarada, fechaCreacion }`. The spec's English shape (`tokenProvider`, `maskedCreditCardNumber`, `creationDate`, `dynamicFields`, `accountId`, `externalId`) is not returned by the live API; `CardTokenDynamicField` was removed.
  - `TransactionDetail` and `TransactionOutput`: `resultadoTransaccion` and `formaPago` are now `ResultadoTransaccionApi` / `FormaPagoApi` (`"ExitosaAprobada" | 0 | …`) because the detail and listing endpoints return **strings** (`"ExitosaAprobada"`, `"PagoNormal"`) even though the spec declares integer enums. The numeric codes are still accepted.

  ### @wompikit/react
  - New `normalizeResultadoTransaccion()` accepts both the string the API returns and the numeric code the spec declares. `useTransactionStatus()`, `WompiStatus` and `WompiRedirectHandler` use it, so a real transaction is no longer reported as `Pendiente` (the previous code only understood numbers).
- dbc1836: ⚠️ BREAKING: alineación con la documentación oficial de Wompi (`docs.wompi.sv`, revisada 2026-10-06).
  - **Las regiones `gt` y `pa` ya no devuelven endpoints muertos.** `getRegionEndpoints("gt" | "pa")` lanza `WompiError` con código `WOMPIKIT_CONFIG_INVALID` en lugar de devolver `https://id.wompi.gt` / `https://id.wompi.pa`: esos hosts **no resuelven en DNS** (verificado con `dig`), así que el cliente nunca podía obtener un token y el fallo aparecía más tarde como un error de red confuso. Se añade `isSupportedRegion()` y `RegionMetadata.supported` / `unsupportedReason`. Si tienes hosts GT/PA que sí funcionan, pasa **ambos** `apiBaseUrl` y `authBaseUrl` (o el `baseUrl` heredado) para seguir usándolos. Solo El Salvador está verificado.
  - **`paymentLinks.addImage()` envía `multipart/form-data`.** El spec declara una parte binaria `imagen`, no el JSON `{ imagenBase64 }` que enviaba el SDK. La firma acepta `Blob`/`File`, `Uint8Array`, `ArrayBuffer` o una cadena base64 (que se decodifica por compatibilidad) y el nuevo `esPrincipal` marca la imagen como principal del enlace.
  - **Nuevos endpoints de imagen en enlaces recurrentes**: `recurring.addImage()` y `recurring.removeImage()` (`POST`/`DELETE /EnlacePagoRecurrente/{id}/imagen`), que existían en el spec y no estaban implementados.
  - **`mpos.createTransaction()` exige `tipoTransaccion` y solo acepta `4` (MPosChip) o `5` (MPosContactless).** Antes era opcional y admitía `0-12`; el `0` de los ejemplos de Wompi es un placeholder del esquema, no un valor válido, así que la validación laxa solo producía `400` del API.
  - **Validación estricta de tarjeta en `POST /TransaccionCompra`.** El número no puede empezar por `3` (Wompi no acepta American Express en este endpoint) y el CVV debe tener exactamente 3 dígitos, tal como documenta la página del endpoint. Los esquemas de 3DS, tokenizada y Visa Direct no cambian.
  - **`transactions.create3DS()` acepta la grafía `tarjetaCreditoDebito`.** La documentación de 3DS usa esa variante en la tabla de campos y `tarjetaCreditoDebido` en el ejemplo; el SDK acepta ambas y siempre envía `tarjetaCreditoDebido` (la del spec), nunca las dos.
  - **Filtros documentados en los listados.** `transactions.list()` acepta además `fechaInicio`, `fechaFin`, `numeroCuenta`, `formaPago`, `resultadoTransaccion`, `emailCliente`, `idAplicativo`, `montoInicial` y `montoFinal`; `paymentLinks.list()` acepta `fechaInicioVigencia`, `fechaFinVigencia`, `nombre`, `idAplicativo`, `activo` e `ids`. Los filtros sin informar ya no se envían en la query (`compactQuery()`), lo que también elimina las claves `undefined` de los mocks.
  - **`tokenization.list()` cambia de firma**: era `list(opts?: RequestOptions)` y ahora es `list(params?: PaginationParams, opts?: RequestOptions)`. El endpoint devuelve un envoltorio paginado y el SDK no enviaba `PaginaActual`/`CantidadPorPagina`.
  - Documentado el alcance real de `region` en `WompiClientConfig` (solo `sv` es alcanzable).

### Minor Changes

- dbc1836: Custom endpoint configuration no longer breaks OAuth:
  - New `apiBaseUrl` and `authBaseUrl` client options (and matching `getRegionEndpoints(region, baseUrl, { apiBaseUrl, authBaseUrl })` overrides) let you point the REST API at a proxy/mock while token requests keep hitting the region's auth server. Previously `baseUrl` replaced **both** endpoints, so any API-only override silently sent `client_id`/`client_secret` to the wrong host.
  - `baseUrl` keeps its historical behavior (overrides both endpoints) for backwards compatibility; explicit per-endpoint options win over it.
  - Custom endpoints are validated: `https:` URLs are accepted, `http:` is only accepted for loopback (`localhost`, `127.0.0.1`, `[::1]`) development servers, and anything else emits a `console.warn` (`isSecureEndpointUrl()` is exported for reuse).
  - (Minor bump: additive options; `baseUrl` behavior unchanged.)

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
