---
title: "@wompikit/types"
description: Tipos canónicos de TypeScript para el API de Wompi SV y la plataforma WompiKit.
---

`@wompikit/types` provee contratos de tipos que reflejan el [OpenAPI público de Wompi SV](https://api.wompi.sv/swagger/v1/swagger.json) (48 llamadas HTTP al API, 50 métodos públicos del SDK). El paquete es casi todo tipos: su único export en tiempo de ejecución es el objeto `WompiErrorCode` (≈0.3 kB gzip).

## Comunes

- `WompiRegion`: `"sv" | "gt" | "pa"`.
- `PaginationParams`: `{ page?, pageSize? }` para endpoints paginados (se traducen a `PaginaActual` / `CantidadPorPagina`).
- `PagedResult<T>`: `{ paginaActual, cantidadPorPagina, totalDeElementos, resultado, totalPaginas }`, el wrapper de listas paginadas del API.
- `RequestOptions`: `{ idempotencyKey?, signal?, headers? }` por operación.

## Autenticación

- `WompiAuthConfig`: `clientId`, `clientSecret`, `audience?`, `region?`, `baseUrl?`.
- `WompiOAuthTokenResponse`: respuesta de `connect/token` con `access_token`, `expires_in` y `token_type`.

## Enlaces de Pago

- `CreatePaymentLinkInput`: `nombreProducto`, `monto?` (**USD**, mínimo `0.01`; `null` deja que el cliente elija el monto), `identificadorEnlaceComercio?`, `idAplicativo?`, `formaPago?`, `cantidadMaximaCuotas?`, `infoProducto?` (`descripcionProducto`, `urlImagenProducto`), `configuracion?` (`urlRedirect`, `urlRetorno`, `urlWebhook`, `esMontoEditable`, …), `vigencia?`, `limitesDeUso?`, `datosAdicionales?`, `idGrupoTarjetas?`. El campo `precio` (centavos) ya no existe: el API lo ignoraba.
- `UpdatePaymentLinkInput`: mismos campos (sin `idAplicativo`); `nombreProducto` e `identificadorEnlaceComercio` son **obligatorios** (el API rechaza un cuerpo parcial con `400`) y el resto es opcional. El identificador no vuelve con ese nombre: `GET /EnlacePago/{id}` lo devuelve en `nombreEnlace`.
- `CreatePaymentLinkOutput`: respuesta de `POST /EnlacePago` (`idEnlace`, `urlEnlace`, `urlEnlaceLargo`, `urlQrCodeEnlace`, `estaProductivo`).
- `PaymentLinkOutput`: modelo devuelto por `GET`/`PUT /EnlacePago/{id}` y por activar/desactivar, con `formaPago`, `infoProducto`, `configuracion`, `vigencia`, `limitesDeUso`, `imagenes` y `transacciones`.
- `PaymentLinkPaymentMethods`, `PaymentLinkProductInfo`, `PaymentLinkConfig`, `PaymentLinkValidity`, `PaymentLinkUsageLimits`, `PaymentLinkImage`: subobjetos de `PaymentLinkOutput`.

## Pagos Recurrentes

- `CreateRecurringLinkInput`: `nombre`, `monto` (**USD**), `diaDePago` (1–31), `idAplicativo?`, `descripcionProducto?`. Los campos `precio` (centavos), `nombreProducto`, `urlRedirect`, `imagenProductoUrl`, `identificadorEnlaceComercio` y `fechaVencimiento` ya no existen: el API los ignoraba.
- `UpdateRecurringLinkInput`: `nombre` y `monto` obligatorios; `diaDePago?`, `idAplicativo?` y `descripcionProducto?` opcionales.
- `CreateRecurringLinkOutput`: respuesta de `POST /EnlacePagoRecurrente` (`idEnlace`, `urlEnlace`, `urlEnlaceLargo`, `urlQrCodeEnlace`, `estaProductivo`).
- `RecurringLinkOutput`: modelo del enlace recurrente, devuelto por `GET`/`PUT /EnlacePagoRecurrente/{id}` y por desactivar.
- `SubscriptionOutput` / `SubscriptionStateCode`: suscripciones del enlace (`id`, `alias`, `monto`, `estado`, `pagosRealizados`, fechas).

## Transacciones

- `TransactionDetail`: detalle devuelto por `GET /TransaccionCompra/{id}` (`resultadoTransaccion`, `esAprobada`, `formaPago`, `datosBitcoin`, …).
- `TransactionOutput`: DTO de salida del API (`resultadoTransaccion`, `esReal`, `esAprobada`, `formaPago`, `idExterno`).
- `ResultadoTransaccionApi` / `FormaPagoApi`: uniones que aceptan el string del API real y el código numérico del spec (el detalle y el listado devuelven strings).
- `CreateTransactionInput` / `CreateTransactionOutput`: cobro sin 3DS (`tarjetaCreditoDebido`, `monto`, `emailCliente`, `nombreCliente`, …).
- `Create3DSTransactionInput` / `Create3DSTransactionOutput`: cobro con 3DS; la salida incluye `urlCompletarPago3Ds` y el input acepta `tarjetaCreditoDebido` o `datosTarjetaTokenizada`.
- `CreateTokenizedTransactionInput` / `CreateTokenizedTransactionOutput`: cobro con tarjeta tokenizada (`tokenTarjeta`, `cvv` obligatorio).
- `CreateVisaDirectTransactionInput` / `CreateVisaDirectTransactionOutput` / `CancelVisaDirectTransactionInput`: transferencias VISA Direct y su anulación.
- `ResultadoTransaccion`: `"ExitosaAprobada" | "ExitosaDeclinada" | "Fallida" | "Pendiente"` (estados de webhook y UI).
- `FormaPago`: `"PagoNormal" | "Puntos" | "Cuotas" | "Bitcoin" | "QuickPay"` (formas de pago del webhook).
- `ResultadoTransaccionCode` / `FormaPagoCode`: los enums numéricos equivalentes del API.
- `CreateQRTransactionInput` / `FinalizeQRTransactionInput` / `QRTransactionResponse`: flujo de pago con QR Wompi.
- `CreateQuickPayTransactionInput` / `QuickPayTransactionResponse` / `QuickPayData`: flujo Quick Pay (`urlQR`, `fechaVencimiento`).
- `CreateBitcoinTransactionInput` / `BitcoinTransactionResponse`: flujo Bitcoin.
- `TransactionConfiguration`: `emailsNotificacion`, `urlWebhook`, `telefonosNotificacion`, `notificarTransaccionCliente`.
- `PaymentReceipt`: comprobante de una transacción (el spec no declara el esquema de respuesta).

## Tokenización

- `TokenizeCardInput`: `numeroTarjeta`, `cvv`, `mesVencimiento`, `anioVencimiento`, `nombreEnTarjeta?`, `idGrupoTarjetas?`.
- `TokenizeCardOutput`: respuesta de `POST /Tokenizacion` (`token`, `tarjetaEnmascarada`).
- `CardTokenOutput`: tarjeta tokenizada devuelta por `GET /Tokenizacion` (`tokenId`, `providerId`, `tarjetaEnmascarada`, `fechaCreacion`). El API real usa estos nombres en español, no los del spec (`maskedCreditCardNumber`, `creationDate`).

## Cuenta, Negocio y Regiones

- `CuentaOutputDto`: datos de la cuenta Wompi y sus aplicativos.
- `UpdateAddressInput`: `idDepartamento`, `idMunicipio`, `urbanizacion`, `calle`, `local`.
- `Business`: datos del aplicativo (`idAplicativo`, `clientIdApi`, `estaProductivo`, `cuotasDisponibles`, `tapOnPhone`, …).
- `RegisterTapOnPhoneInput`: `{ deviceId }`.
- `IsoRegion`: `{ codigoIso, nombre, ciudades }`.

## mPOS

- `WompiMposOutput`: terminal registrada (`mposId`, `friendlyName`, `assignmentDate`, `state`).
- `RequestMposInput` / `RequestMposResponse`: solicitud de terminal (`paymentUrl`, `requestedMposData`).
- `RegisterMposInput` / `RegisterMposResponse`: registro masivo (`mposId`, `friendlyName`).
- `CreateMposTransactionInput` / `CreateBandaTransactionInput`: cobros por chip (`tlv`, `posId`, `tipoTransaccion`) y por banda. `tipoTransaccion` es **obligatorio** y de tipo `MposTransactionInputType` (`4` MPosChip o `5` MPosContactless`): el `0` de los ejemplos de Wompi es un placeholder del esquema. `MposTransactionType` (`0-12`) se reserva para las respuestas.
- `MposTransactionOutput` / `MposBandaTransactionOutput`: respuestas de los cobros mPOS.
- `SendMposReceiptInput`: `{ idTransaccion, email }` para `POST /TransaccionCompra/Mpos/{id}/enviar-comprobante`.
- `AddSignatureInput`: `{ idTransaccion, file: Blob }` para `POST /TransaccionCompra/Mpos/{id}/firma` (multipart).
- `AddSignatureResponse`: `{ urlFirma }`.

## Estadísticas

- `DailyStatsParams`: `{ fechaInicio?, fechaFin? }`.
- `DailyStats`: `{ montoTotalDiario, transaccionesAprobadasDelDia, transaccionesDeclinadasDelDia, fechaConsulta? }`.

## Webhooks

- `WompiWebhookPayload`: formato crudo enviado por Wompi (`IdCuenta`, `FechaTransaccion`, `Monto`, `ModuloUtilizado`, `FormaPagoUtilizada`, `IdTransaccion`, `ResultadoTransaccion`, `CodigoAutorizacion`, `IdIntentoPago`, `Cantidad`, `EsProductiva`, `Aplicativo`, `EnlacePago`, `cliente`).
- `ParsedWebhookEvent`: unión discriminada para `switch (event.type)`.

## Errores

- `WompiErrorCode`: códigos canónicos (`WOMPIKIT_AUTH_FAILED`, `WOMPIKIT_NETWORK_ERROR`, `WOMPIKIT_VALIDATION_ERROR`, …).
- `WompiErrorDetails`: estructura de un error (`code`, `statusCode?`, `retriable`, `message`, `messageLocalized?`, `docs?`).
