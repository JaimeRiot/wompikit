# @wompikit/checkout

## 2.0.3

### Patch Changes

- 6c8f009: Se añade el campo `funding` con el enlace de GitHub Sponsors (`https://github.com/sponsors/JaimeRiot`) para habilitar el botón de patrocinio en npm y en `npm fund`. Solo metadatos: el código, las dependencias y la licencia MIT no cambian.
- Updated dependencies [6c8f009]
  - @wompikit/core@2.0.2
  - @wompikit/react@2.0.3
  - @wompikit/types@2.0.1

## 2.0.2

### Patch Changes

- 21dbc1b: Alineación de estilos con los tokens de diseño `--wk-*` y mejoras de accesibilidad y claridad visual (#37, #39).
  - **Tokens compartidos.** `wompi-theme.css` y `checkout.css` ahora derivan sus variables `--wompi-*` y `--wompi-checkout-*` de `--wk-*` con valores de respaldo, sin inyectar reglas globales de elemento en el host.
  - **Accesibilidad.** Se añadieron estados `:focus-visible` y soporte para `prefers-reduced-motion` en ambos paquetes.
  - **Interfaz.** Se ajustaron componentes y textos para mejorar la legibilidad y el contraste; la lógica de pagos y las firmas públicas no cambian.
- Updated dependencies [21dbc1b]
  - @wompikit/react@2.0.2

## 2.0.1

### Patch Changes

- Updated dependencies [b2c2865]
  - @wompikit/core@2.0.1
  - @wompikit/react@2.0.1

## 2.0.0

### Major Changes

- dbc1836: ⚠️ BREAKING: `WompiCheckout` no longer approves a simulated payment when `onProcessPayment` is missing.
  - **No implicit mock approvals.** When no `onProcessPayment` handler is provided, the checkout now ends in a visible error ("Pago No Procesado" with an explicit "el checkout no tiene un manejador de pagos" message) instead of silently approving a random `AUTH-XXXXXX` payment.
  - **New `simulatePayment` prop (default `false`).** Demos, playgrounds and tests must opt in explicitly. When enabled without a handler, the checkout approves a simulated payment labelled "Simulación — sin cargo real" and uses a `SIM-` prefixed authorization code, so a simulation can never be confused with a real charge. The payment step also shows a "Modo demo" notice before paying.
  - `apps/playground` now passes `simulatePayment` explicitly and labels the demo in its UI.

### Patch Changes

- dbc1836: Restore the `"use client"` directive in the published bundles. `treeshake: true` made esbuild drop the banner ("Module level directives cause errors when bundled ... was ignored"), so importing `@wompikit/checkout` from a Next.js Server Component failed. Tree shaking is no longer enabled for this entry (matching `@wompikit/react`) and a regression test now builds the real tsup config and asserts the directive is the first line of both `dist/index.js` and `dist/index.cjs`.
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
  - @wompikit/react@2.0.0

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
  - @wompikit/react@1.0.0
