---

"@wompikit/webhooks": minor
"@wompikit/react": patch
---

Validación del hash de la Redirect URL y comparación de firmas sin distinguir mayúsculas.

### @wompikit/webhooks

- **Nuevo módulo de validación del redirect** (`docs.wompi.sv/redirect-url/validar-parametros-url-redirect`), que el SDK no cubría: `verifyRedirectHash()`, `assertRedirectHash()`, `computeRedirectHash()`, `extractRedirectParams()`, `detectRedirectVariant()` y `buildRedirectHashPayload()`, con las constantes `API_REDIRECT_HASH_ORDER` y `PAYMENT_LINK_REDIRECT_HASH_ORDER`. Verifica el HMAC-SHA256 (hex, minúsculas, comparación timing-safe) sobre los parámetros concatenados en el orden documentado para cada flujo: `api` (`idTransaccion`, `monto`, `esReal`, `formaPago`, `esAprobada`, `codigoAutorizacion`, `mensaje`) y `payment_link` (`identificadorEnlaceComercio`, `idTransaccion`, `idEnlace`, `monto`), con autodetección de variante. `verifyRedirectHash()` devuelve un resultado inspeccionable (`valid`, `reason`, `signedPayload`, `expectedHash`) y `assertRedirectHash()` lanza `WebhookError`. **Debe ejecutarse en el servidor**: la clave es el API Secret de la aplicación y nunca debe llegar al navegador.
- **Nuevos códigos de error** `REDIRECT_INVALID_HASH` y `REDIRECT_MALFORMED` en `WebhookErrorCode` (minor: los `switch` exhaustivos sobre el union deben contemplarlos).
- **La firma del webhook se compara sin distinguir mayúsculas.** Un `wompi_hash` en mayúsculas era rechazado aunque fuese correcto; ahora coincide con el comportamiento del SDK de PHP.
- Documentado que la ventana anti-replay de 300 s es una política de WompiKit y no un requisito de Wompi, y que se mide contra `FechaTransaccion` (no contra la entrega), por lo que conviene ampliarla si se reciben notificaciones retrasadas o reintentadas.

### @wompikit/react

- `WompiRedirectHandler` documenta que **no** valida el parámetro `hash` (requiere el API Secret, que no puede exponerse al navegador) y que el resultado se obtiene reconsultando el API; la verificación del hash corresponde al servidor con `verifyRedirectHash()`.
