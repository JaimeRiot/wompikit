---
title: "@wompikit/types"
description: Canonical TypeScript type definitions for the Wompi SV API and the WompiKit platform.
---

`@wompikit/types` provides type contracts that mirror the [public Wompi SV OpenAPI spec](https://api.wompi.sv/swagger/v1/swagger.json) (48 HTTP calls to the API, 50 public SDK methods). The package is almost entirely types: its only runtime export is the `WompiErrorCode` object (≈0.3 kB gzip).

## Common

- `WompiRegion`: `"sv" | "gt" | "pa"`.
- `PaginationParams`: `{ page?, pageSize? }` for paginated endpoints (mapped to `PaginaActual` / `CantidadPorPagina`).
- `PagedResult<T>`: `{ paginaActual, cantidadPorPagina, totalDeElementos, resultado, totalPaginas }`, the API's paged-list wrapper.
- `RequestOptions`: `{ idempotencyKey?, signal?, headers? }` per operation.

## Authentication

- `WompiAuthConfig`: `clientId`, `clientSecret`, `audience?`, `region?`, `baseUrl?`.
- `WompiOAuthTokenResponse`: `connect/token` response with `access_token`, `expires_in`, and `token_type`.

## Payment Links

- `CreatePaymentLinkInput`: `nombreProducto`, `monto?` (**USD**, minimum `0.01`; `null` lets the payer choose the amount), `identificadorEnlaceComercio?`, `idAplicativo?`, `formaPago?`, `cantidadMaximaCuotas?`, `infoProducto?` (`descripcionProducto`, `urlImagenProducto`), `configuracion?` (`urlRedirect`, `urlRetorno`, `urlWebhook`, `esMontoEditable`, …), `vigencia?`, `limitesDeUso?`, `datosAdicionales?`, `idGrupoTarjetas?`. The `precio` field (cents) is gone: the API ignored it.
- `UpdatePaymentLinkInput`: the same fields (minus `idAplicativo`); `nombreProducto` and `identificadorEnlaceComercio` are **required** (the API rejects a partial body with `400`) and the rest are optional. The identifier does not come back under that name: `GET /EnlacePago/{id}` returns it in `nombreEnlace`.
- `CreatePaymentLinkOutput`: response of `POST /EnlacePago` (`idEnlace`, `urlEnlace`, `urlEnlaceLargo`, `urlQrCodeEnlace`, `estaProductivo`).
- `PaymentLinkOutput`: model returned by `GET`/`PUT /EnlacePago/{id}` and by activate/deactivate, with `formaPago`, `infoProducto`, `configuracion`, `vigencia`, `limitesDeUso`, `imagenes`, and `transacciones`.
- `PaymentLinkPaymentMethods`, `PaymentLinkProductInfo`, `PaymentLinkConfig`, `PaymentLinkValidity`, `PaymentLinkUsageLimits`, `PaymentLinkImage`: sub-objects of `PaymentLinkOutput`.

## Recurring Payments

- `CreateRecurringLinkInput`: `nombre`, `monto` (**USD**), `diaDePago` (1–31), `idAplicativo?`, `descripcionProducto?`. The `precio` (cents), `nombreProducto`, `urlRedirect`, `imagenProductoUrl`, `identificadorEnlaceComercio` and `fechaVencimiento` fields are gone: the API ignored them.
- `UpdateRecurringLinkInput`: `nombre` and `monto` are required; `diaDePago?`, `idAplicativo?` and `descripcionProducto?` are optional.
- `CreateRecurringLinkOutput`: response of `POST /EnlacePagoRecurrente` (`idEnlace`, `urlEnlace`, `urlEnlaceLargo`, `urlQrCodeEnlace`, `estaProductivo`).
- `RecurringLinkOutput`: recurring link model returned by `GET`/`PUT /EnlacePagoRecurrente/{id}` and by deactivate.
- `SubscriptionOutput` / `SubscriptionStateCode`: link subscriptions (`id`, `alias`, `monto`, `estado`, `pagosRealizados`, dates).

## Transactions

- `TransactionDetail`: detail returned by `GET /TransaccionCompra/{id}` (`resultadoTransaccion`, `esAprobada`, `formaPago`, `datosBitcoin`, …).
- `TransactionOutput`: API output DTO (`resultadoTransaccion`, `esReal`, `esAprobada`, `formaPago`, `idExterno`).
- `ResultadoTransaccionApi` / `FormaPagoApi`: unions accepting both the live API string and the spec numeric code (the detail and listing endpoints return strings).
- `CreateTransactionInput` / `CreateTransactionOutput`: non-3DS charge (`tarjetaCreditoDebido`, `monto`, `emailCliente`, `nombreCliente`, …).
- `Create3DSTransactionInput` / `Create3DSTransactionOutput`: 3DS charge; the output includes `urlCompletarPago3Ds` and the input accepts `tarjetaCreditoDebido` or `datosTarjetaTokenizada`.
- `CreateTokenizedTransactionInput` / `CreateTokenizedTransactionOutput`: tokenized-card charge (`tokenTarjeta`, required `cvv`).
- `CreateVisaDirectTransactionInput` / `CreateVisaDirectTransactionOutput` / `CancelVisaDirectTransactionInput`: VISA Direct transfers and their cancellation.
- `ResultadoTransaccion`: `"ExitosaAprobada" | "ExitosaDeclinada" | "Fallida" | "Pendiente"` (webhook and UI statuses).
- `FormaPago`: `"PagoNormal" | "Puntos" | "Cuotas" | "Bitcoin" | "QuickPay"` (webhook payment methods).
- `ResultadoTransaccionCode` / `FormaPagoCode`: the equivalent numeric API enums.
- `CreateQRTransactionInput` / `FinalizeQRTransactionInput` / `QRTransactionResponse`: QR Wompi payment flow.
- `CreateQuickPayTransactionInput` / `QuickPayTransactionResponse` / `QuickPayData`: Quick Pay flow (`urlQR`, `fechaVencimiento`).
- `CreateBitcoinTransactionInput` / `BitcoinTransactionResponse`: Bitcoin flow.
- `TransactionConfiguration`: `emailsNotificacion`, `urlWebhook`, `telefonosNotificacion`, `notificarTransaccionCliente`.
- `PaymentReceipt`: transaction receipt (the spec declares no response schema).

## Tokenization

- `TokenizeCardInput`: `numeroTarjeta`, `cvv`, `mesVencimiento`, `anioVencimiento`, `nombreEnTarjeta?`, `idGrupoTarjetas?`.
- `TokenizeCardOutput`: response of `POST /Tokenizacion` (`token`, `tarjetaEnmascarada`).
- `CardTokenOutput`: tokenized card returned by `GET /Tokenizacion` (`tokenId`, `providerId`, `tarjetaEnmascarada`, `fechaCreacion`). The live API uses these Spanish names, not the spec names (`maskedCreditCardNumber`, `creationDate`).

## Account, Business, and Regions

- `CuentaOutputDto`: Wompi account data and its applications.
- `UpdateAddressInput`: `idDepartamento`, `idMunicipio`, `urbanizacion`, `calle`, `local`.
- `Business`: application data (`idAplicativo`, `clientIdApi`, `estaProductivo`, `cuotasDisponibles`, `tapOnPhone`, …).
- `RegisterTapOnPhoneInput`: `{ deviceId }`.
- `IsoRegion`: `{ codigoIso, nombre, ciudades }`.

## mPOS

- `WompiMposOutput`: registered terminal (`mposId`, `friendlyName`, `assignmentDate`, `state`).
- `RequestMposInput` / `RequestMposResponse`: terminal request (`paymentUrl`, `requestedMposData`).
- `RegisterMposInput` / `RegisterMposResponse`: bulk registration (`mposId`, `friendlyName`).
- `CreateMposTransactionInput` / `CreateBandaTransactionInput`: chip (`tlv`, `posId`, `tipoTransaccion`) and stripe charges. `tipoTransaccion` is **required** and typed `MposTransactionInputType` (`4` MPosChip or `5` MPosContactless`): the `0` in Wompi's examples is a schema placeholder. `MposTransactionType` (`0-12`) is reserved for responses.
- `MposTransactionOutput` / `MposBandaTransactionOutput`: mPOS charge responses.
- `SendMposReceiptInput`: `{ idTransaccion, email }` for `POST /TransaccionCompra/Mpos/{id}/enviar-comprobante`.
- `AddSignatureInput`: `{ idTransaccion, file: Blob }` for `POST /TransaccionCompra/Mpos/{id}/firma` (multipart).
- `AddSignatureResponse`: `{ urlFirma }`.

## Statistics

- `DailyStatsParams`: `{ fechaInicio?, fechaFin? }`.
- `DailyStats`: `{ montoTotalDiario, transaccionesAprobadasDelDia, transaccionesDeclinadasDelDia, fechaConsulta? }`.

## Webhooks

- `WompiWebhookPayload`: raw payload sent by Wompi (`IdCuenta`, `FechaTransaccion`, `Monto`, `ModuloUtilizado`, `FormaPagoUtilizada`, `IdTransaccion`, `ResultadoTransaccion`, `CodigoAutorizacion`, `IdIntentoPago`, `Cantidad`, `EsProductiva`, `Aplicativo`, `EnlacePago`, `cliente`).
- `ParsedWebhookEvent`: discriminated union for `switch (event.type)`.

## Errors

- `WompiErrorCode`: canonical codes (`WOMPIKIT_AUTH_FAILED`, `WOMPIKIT_NETWORK_ERROR`, `WOMPIKIT_VALIDATION_ERROR`, …).
- `WompiErrorDetails`: error structure (`code`, `statusCode?`, `retriable`, `message`, `messageLocalized?`, `docs?`).
