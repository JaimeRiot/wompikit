---

"@wompikit/types": major
"@wompikit/core": major
"@wompikit/react": major
---

⚠️ BREAKING: fix the bugs surfaced by the E2E smoke test against the real Wompi SV API (`https://api.wompi.sv`, 2026-09-27).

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
