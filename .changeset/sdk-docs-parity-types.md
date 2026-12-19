---
"@wompikit/types": major
---

⚠️ BREAKING: tipos alineados con `docs.wompi.sv` (revisado 2026-10-06).

- **`CreateMposTransactionInput.tipoTransaccion` es obligatorio y de tipo `MposTransactionInputType` (`4 | 5`)** — `4` MPosChip, `5` MPosContactless. La doc marca el campo como requerido y el `0` de sus ejemplos JSON es un placeholder del esquema. `MposTransactionType` (`0-12`) se mantiene para las **respuestas**, donde el API puede devolver cualquier valor del enum `POSExterno`.
- **`Create3DSTransactionInput` acepta `tarjetaCreditoDebito`** como alias de `tarjetaCreditoDebido`: la propia documentación de 3DS usa una grafía en el ejemplo y la otra en la tabla de campos.
- **`CreateTransactionOutput.formaPago` y `QuickPayTransactionResponse.formaPago` pasan a `FormaPagoApi`** (igual que `TransactionOutput` y `TransactionDetail`): el spec declara el enum entero, pero el servicio ha sido observado serializándolo como cadena (`"PagoNormal"`) en los endpoints de lectura. Los códigos numéricos siguen siendo válidos.
- **Nuevos tipos de filtros**: `PaymentLinkListFilters` (vigencia, nombre, aplicativo, activo, ids + paginación) y `TransactionListFilters` (ventana de fechas y montos, cuenta, forma de pago, resultado, email, aplicativo + paginación), con los nombres de query que documenta Wompi. Wompi no expone filtro por `idExterno`.
- **Nuevos tipos de imagen**: `PaymentLinkImageSource` (`Blob | Uint8Array | ArrayBuffer | string`) y `AddPaymentLinkImageOptions` (`esPrincipal`), para los endpoints `POST /EnlacePago/{id}/imagen` y `POST /EnlacePagoRecurrente/{id}/imagen`, que son `multipart/form-data`.
