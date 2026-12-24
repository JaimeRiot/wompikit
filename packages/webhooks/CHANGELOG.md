# @wompikit/webhooks

## 1.1.2

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/types@2.0.1

## 1.1.1

### Patch Changes

- 137332f: Validación de forma del payload JSON en `verifyWebhookSignature()` (#25).
  - **`verifyWebhookSignature()` rechaza payloads JSON que no son objetos.** `null`, arrays y primitivas con firma válida lanzan `WebhookError` con código `WEBHOOK_MALFORMED` en lugar de devolverse como `WompiWebhookPayload` o provocar un `TypeError`; `createWebhookHandler()` notifica así un `WebhookError` real en `onError`.
  - Los SDK de PHP (`WebhookVerifier::verify()`) y Python (`verify_webhook()`) aplican la misma validación para mantener la paridad de comportamiento.

## 1.1.0

### Minor Changes

- dbc1836: Validación del hash de la Redirect URL y comparación de firmas sin distinguir mayúsculas.

  ### @wompikit/webhooks
  - **Nuevo módulo de validación del redirect** (`docs.wompi.sv/redirect-url/validar-parametros-url-redirect`), que el SDK no cubría: `verifyRedirectHash()`, `assertRedirectHash()`, `computeRedirectHash()`, `extractRedirectParams()`, `detectRedirectVariant()` y `buildRedirectHashPayload()`, con las constantes `API_REDIRECT_HASH_ORDER` y `PAYMENT_LINK_REDIRECT_HASH_ORDER`. Verifica el HMAC-SHA256 (hex, minúsculas, comparación timing-safe) sobre los parámetros concatenados en el orden documentado para cada flujo: `api` (`idTransaccion`, `monto`, `esReal`, `formaPago`, `esAprobada`, `codigoAutorizacion`, `mensaje`) y `payment_link` (`identificadorEnlaceComercio`, `idTransaccion`, `idEnlace`, `monto`), con autodetección de variante. `verifyRedirectHash()` devuelve un resultado inspeccionable (`valid`, `reason`, `signedPayload`, `expectedHash`) y `assertRedirectHash()` lanza `WebhookError`. **Debe ejecutarse en el servidor**: la clave es el API Secret de la aplicación y nunca debe llegar al navegador.
  - **Nuevos códigos de error** `REDIRECT_INVALID_HASH` y `REDIRECT_MALFORMED` en `WebhookErrorCode` (minor: los `switch` exhaustivos sobre el union deben contemplarlos).
  - **La firma del webhook se compara sin distinguir mayúsculas.** Un `wompi_hash` en mayúsculas era rechazado aunque fuese correcto; ahora coincide con el comportamiento del SDK de PHP.
  - Documentado que la ventana anti-replay de 300 s es una política de WompiKit y no un requisito de Wompi, y que se mide contra `FechaTransaccion` (no contra la entrega), por lo que conviene ampliarla si se reciben notificaciones retrasadas o reintentadas.

  ### @wompikit/react
  - `WompiRedirectHandler` documenta que **no** valida el parámetro `hash` (requiere el API Secret, que no puede exponerse al navegador) y que el resultado se obtiene reconsultando el API; la verificación del hash corresponde al servidor con `verifyRedirectHash()`.
- dbc1836: Webhook parsing and validation fixes:
  - **`Fallida` is no longer reported as `pending`.** `parseWebhook()` now maps `Fallida` — and any other non-standard result that is neither approved, declined nor pending — to the new `transaction.failed` event. `Pendiente` keeps its own `transaction.pending` type. (Minor bump: this adds a new variant to the public `ParsedWebhookEvent` union, which exhaustive `switch` statements must now handle.)
  - **No fabricated timestamps.** When `FechaTransaccion` is missing or not a valid date, `parseWebhook()` throws a typed `WebhookError` (`WEBHOOK_MALFORMED`) instead of silently using `new Date()`, which defeated the anti-replay window downstream.
  - **`WebhookValidator.parseEvent()` can no longer parse unverified input.** It now requires either the `signature` as a second argument (verify + parse in one step) or a previous successful `verify(payload, signature)` call for the exact same payload; otherwise it throws `WebhookError` (`WEBHOOK_INVALID_SIGNATURE`). The change is source-compatible with the existing `verify()` → `parseEvent()` flow.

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
