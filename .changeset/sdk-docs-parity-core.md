---
"@wompikit/core": major
---

⚠️ BREAKING: alineación con la documentación oficial de Wompi (`docs.wompi.sv`, revisada 2026-10-06).

- **Las regiones `gt` y `pa` ya no devuelven endpoints muertos.** `getRegionEndpoints("gt" | "pa")` lanza `WompiError` con código `WOMPIKIT_CONFIG_INVALID` en lugar de devolver `https://id.wompi.gt` / `https://id.wompi.pa`: esos hosts **no resuelven en DNS** (verificado con `dig`), así que el cliente nunca podía obtener un token y el fallo aparecía más tarde como un error de red confuso. Se añade `isSupportedRegion()` y `RegionMetadata.supported` / `unsupportedReason`. Si tienes hosts GT/PA que sí funcionan, pasa **ambos** `apiBaseUrl` y `authBaseUrl` (o el `baseUrl` heredado) para seguir usándolos. Solo El Salvador está verificado.
- **`paymentLinks.addImage()` envía `multipart/form-data`.** El spec declara una parte binaria `imagen`, no el JSON `{ imagenBase64 }` que enviaba el SDK. La firma acepta `Blob`/`File`, `Uint8Array`, `ArrayBuffer` o una cadena base64 (que se decodifica por compatibilidad) y el nuevo `esPrincipal` marca la imagen como principal del enlace.
- **Nuevos endpoints de imagen en enlaces recurrentes**: `recurring.addImage()` y `recurring.removeImage()` (`POST`/`DELETE /EnlacePagoRecurrente/{id}/imagen`), que existían en el spec y no estaban implementados.
- **`mpos.createTransaction()` exige `tipoTransaccion` y solo acepta `4` (MPosChip) o `5` (MPosContactless).** Antes era opcional y admitía `0-12`; el `0` de los ejemplos de Wompi es un placeholder del esquema, no un valor válido, así que la validación laxa solo producía `400` del API.
- **Validación estricta de tarjeta en `POST /TransaccionCompra`.** El número no puede empezar por `3` (Wompi no acepta American Express en este endpoint) y el CVV debe tener exactamente 3 dígitos, tal como documenta la página del endpoint. Los esquemas de 3DS, tokenizada y Visa Direct no cambian.
- **`transactions.create3DS()` acepta la grafía `tarjetaCreditoDebito`.** La documentación de 3DS usa esa variante en la tabla de campos y `tarjetaCreditoDebido` en el ejemplo; el SDK acepta ambas y siempre envía `tarjetaCreditoDebido` (la del spec), nunca las dos.
- **Filtros documentados en los listados.** `transactions.list()` acepta además `fechaInicio`, `fechaFin`, `numeroCuenta`, `formaPago`, `resultadoTransaccion`, `emailCliente`, `idAplicativo`, `montoInicial` y `montoFinal`; `paymentLinks.list()` acepta `fechaInicioVigencia`, `fechaFinVigencia`, `nombre`, `idAplicativo`, `activo` e `ids`. Los filtros sin informar ya no se envían en la query (`compactQuery()`), lo que también elimina las claves `undefined` de los mocks.
- **`tokenization.list()` cambia de firma**: era `list(opts?: RequestOptions)` y ahora es `list(params?: PaginationParams, opts?: RequestOptions)`. El endpoint devuelve un envoltorio paginado y el SDK no enviaba `PaginaActual`/`CantidadPorPagina`.
- Documentado el alcance real de `region` en `WompiClientConfig` (solo `sv` es alcanzable).
