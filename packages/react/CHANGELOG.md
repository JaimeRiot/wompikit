# @wompikit/react

## 2.0.3

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/core@2.0.2
  - @wompikit/types@2.0.1

## 2.0.2

### Patch Changes

- 21dbc1b: Alineación de estilos con los tokens de diseño `--wk-*` y mejoras de accesibilidad y claridad visual (#37, #39).
  - **Tokens compartidos.** `wompi-theme.css` y `checkout.css` ahora derivan sus variables `--wompi-*` y `--wompi-checkout-*` de `--wk-*` con valores de respaldo, sin inyectar reglas globales de elemento en el host.
  - **Accesibilidad.** Se añadieron estados `:focus-visible` y soporte para `prefers-reduced-motion` en ambos paquetes.
  - **Interfaz.** Se ajustaron componentes y textos para mejorar la legibilidad y el contraste; la lógica de pagos y las firmas públicas no cambian.

## 2.0.1

### Patch Changes

- Updated dependencies [b2c2865]
  - @wompikit/core@2.0.1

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

### Minor Changes

- dbc1836: `WompiThreeDsChallenge` no longer trusts 3DS bridge messages from arbitrary origins:
  - The `WOMPI_3DS_COMPLETE` message is only accepted when `event.origin` matches the expected ACS origin **and** `event.source` is the challenge iframe's `contentWindow`. Previously any page able to `postMessage` to the window could fake a successful 3DS authentication and trigger `onSuccess()`.
  - New optional `expectedOrigin` prop for out-of-iframe redirect bridges. Its default is the origin of `challengeUrl` (relative URLs resolve against the app origin), so no configuration is needed for the common case.
  - (Minor bump: new public prop; the new default intentionally ignores messages that used to be accepted.)

### Patch Changes

- dbc1836: Package metadata cleanup: correct `sideEffects` flags, drop unused dependencies, and declare the test runner explicitly.
  - **`sideEffects` is now declared on every package**: `false` for the libraries with no side-effectful imports, and `["**/*.css"]` for `@wompikit/react` and `@wompikit/checkout`, whose stylesheets consumers import through `./styles/*` (a plain `false` would let bundlers tree-shake the CSS import away).
  - **Removed unused dependencies** (verified with an import grep across `src/` and `test/`): `@wompikit/types` from `@wompikit/analytics` and `@wompikit/dte`, `zod` from `@wompikit/fraud-rules` and `@wompikit/whatsapp`, `nanoid` from `@wompikit/dte`, and `msw` from `@wompikit/core`.
  - **`vitest` is now declared** in `@wompikit/core`, `@wompikit/cli`, `create-wompikit`, `@wompikit/types` and `@wompikit/webhooks` (their `test` scripts used it without declaring it), and all packages now pin the same major (`^5.0.1`; `@wompikit/dte`, `@wompikit/fraud-rules` and `@wompikit/whatsapp` were on `^3.0.7`).
  - `@wompikit/types`' test suite now asserts the real contract instead of self-referential literals: the canonical `WompiErrorCode` map at runtime and the published type surface with `expectTypeOf`, which is checked by `tsc --noEmit`.
- dbc1836: Validación del hash de la Redirect URL y comparación de firmas sin distinguir mayúsculas.

  ### @wompikit/webhooks
  - **Nuevo módulo de validación del redirect** (`docs.wompi.sv/redirect-url/validar-parametros-url-redirect`), que el SDK no cubría: `verifyRedirectHash()`, `assertRedirectHash()`, `computeRedirectHash()`, `extractRedirectParams()`, `detectRedirectVariant()` y `buildRedirectHashPayload()`, con las constantes `API_REDIRECT_HASH_ORDER` y `PAYMENT_LINK_REDIRECT_HASH_ORDER`. Verifica el HMAC-SHA256 (hex, minúsculas, comparación timing-safe) sobre los parámetros concatenados en el orden documentado para cada flujo: `api` (`idTransaccion`, `monto`, `esReal`, `formaPago`, `esAprobada`, `codigoAutorizacion`, `mensaje`) y `payment_link` (`identificadorEnlaceComercio`, `idTransaccion`, `idEnlace`, `monto`), con autodetección de variante. `verifyRedirectHash()` devuelve un resultado inspeccionable (`valid`, `reason`, `signedPayload`, `expectedHash`) y `assertRedirectHash()` lanza `WebhookError`. **Debe ejecutarse en el servidor**: la clave es el API Secret de la aplicación y nunca debe llegar al navegador.
  - **Nuevos códigos de error** `REDIRECT_INVALID_HASH` y `REDIRECT_MALFORMED` en `WebhookErrorCode` (minor: los `switch` exhaustivos sobre el union deben contemplarlos).
  - **La firma del webhook se compara sin distinguir mayúsculas.** Un `wompi_hash` en mayúsculas era rechazado aunque fuese correcto; ahora coincide con el comportamiento del SDK de PHP.
  - Documentado que la ventana anti-replay de 300 s es una política de WompiKit y no un requisito de Wompi, y que se mide contra `FechaTransaccion` (no contra la entrega), por lo que conviene ampliarla si se reciben notificaciones retrasadas o reintentadas.

  ### @wompikit/react
  - `WompiRedirectHandler` documenta que **no** valida el parámetro `hash` (requiere el API Secret, que no puede exponerse al navegador) y que el resultado se obtiene reconsultando el API; la verificación del hash corresponde al servidor con `verifyRedirectHash()`.
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
- Updated dependencies [dbc1836]
  - @wompikit/core@2.0.0
  - @wompikit/types@2.0.0

## 1.0.0

### Major Changes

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

- Updated dependencies [4b334e0]
- Updated dependencies [05c62ff]
- Updated dependencies [ba1f055]
  - @wompikit/core@1.0.0
  - @wompikit/types@1.0.0
