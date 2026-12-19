---

title: Limitaciones de la API de Wompi SV
description: Capacidades que el API de Wompi El Salvador no expone y cómo trabajar alrededor de cada una.
---

Esta página documenta lo que el API de Wompi El Salvador **no** ofrece hoy. Todo lo aquí descrito fue verificado contra el [OpenAPI público](https://api.wompi.sv/swagger/v1/swagger.json) y la [documentación oficial](https://docs.wompi.sv). Conocer estos límites evita diseñar funcionalidades que la pasarela no puede cumplir.

:::caution
Varias de estas limitaciones no tienen solución dentro del API: requieren procesos manuales en el [panel de Wompi](https://panel.wompi.sv) o habilitación por parte del soporte de Wompi.
:::

## Resumen

| #   | Limitación                                                   | Alternativa                                                                  |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 1   | Sin API de reembolsos ni anulaciones de tarjeta              | Reembolso manual desde el panel; anulación VISA Direct requiere habilitación |
| 2   | Sin API de disputas ni chargebacks                           | Gestión manual con Wompi                                                     |
| 3   | Sin payouts ni split payments                                | Un solo comercio receptor por transacción                                    |
| 4   | Sin idempotencia del lado del servidor                       | Usar `idExterno` y reconciliar por consulta o webhook                        |
| 5   | Sin API de liquidaciones                                     | Exportes del panel de Wompi                                                  |
| 6   | Sin sandbox                                                  | Modo desarrollo por negocio, simulado con CVV `111`                          |
| 7   | Webhooks solo de transacciones exitosas                      | Consultar `GET /TransaccionCompra/{id}`                                      |
| 8   | CVV obligatorio en cada cobro tokenizado                     | `EnlacePagoRecurrente` con afiliación manual                                 |
| 9   | Solo USD                                                     | Montos en dólares estadounidenses                                            |
| 10  | Amex excluido en la ruta sin 3DS                             | Usar 3DS o un enlace de pago                                                 |
| 11  | Nequi, VISA Direct y el cobro sin 3DS requieren habilitación | Contactar al soporte de Wompi                                                |
| 12  | `recurring.get()` responde 403 en modo desarrollo            | Usar `recurring.list()` (el enlace nuevo queda en la última página)          |
| 13  | Los hosts de Wompi Guatemala y Panamá no existen             | Solo El Salvador (`region: "sv"`) está soportado                             |

---

## 1. Sin API de reembolsos ni anulaciones de tarjeta

No existe ningún endpoint para reembolsar o anular un cobro con tarjeta de crédito o débito. El SDK no expone `transactions.refund` ni ningún equivalente.

- **Reembolsos**: se gestionan manualmente desde el panel de Wompi.
- **Anulación VISA Direct**: el único endpoint de anulación del API es `PUT /TransaccionCompra/visa-direct/{idTransaccion}/anular`, aplicable solo a transacciones creadas por VISA Direct, que además requiere habilitación por soporte.
- Las transacciones de Bitcoin, Quick Pay y QR Wompi tampoco exponen reembolsos.

## 2. Sin API de disputas ni chargebacks

El API no expone endpoints ni webhooks de disputas o chargebacks. Si un tarjetahabiente abre una disputa, el comercio se entera por los canales de Wompi (correo o contacto del equipo de soporte), no por la API.

## 3. Sin payouts ni split payments

Wompi liquida el 100% del cobro al comercio dueño de la cuenta. No hay endpoints para:

- pagar a terceros (payouts),
- dividir un cobro entre varios comercios (split payments / marketplace),
- transferir a una cuenta bancaria arbitraria.

## 4. Sin idempotencia del lado del servidor

El SDK genera un encabezado `Idempotency-Key` en cada operación mutante (`POST`, `PUT`, `DELETE`), pero **Wompi no lo procesa**: no existe deduplicación en el servidor. Si reintentas un `POST` tras un timeout, puedes crear una segunda transacción.

- Usa `idExterno` (hasta 50 caracteres) para correlacionar tu orden con la transacción; el API lo devuelve en la respuesta y lo incluye en reportes. El SDK lo expone en `quickPay.create`, `transactions.create`, `transactions.create3DS` y `transactions.createVisaDirect`.
- Antes de reintentar un cobro, consulta la transacción por ID o espera el webhook.
- El SDK **no reintenta automáticamente** operaciones de escritura (`POST`/`PUT`/`PATCH`/`DELETE`): un timeout puede haber creado la transacción del lado del servidor (por ejemplo, `POST /Tokenizacion` tarda ~31 s y su token se crea aunque el cliente aborte). Solo `GET` se reintenta por defecto, ante errores de red y `5xx`/`429`. Si necesitas reintentar una escritura, hazlo manualmente después de confirmar el estado con una consulta.

## 5. Sin API de liquidaciones

No hay endpoint de settlement, liquidaciones ni conciliación bancaria. `wompi.statistics.daily()` solo devuelve agregados del día (`montoTotalDiario`, `transaccionesAprobadasDelDia`, `transaccionesDeclinadasDelDia`). Los reportes de liquidación se descargan desde el panel de Wompi.

## 6. Sin sandbox: el modo desarrollo es por negocio

No existe un host de pruebas ni credenciales _sandbox_. Para probar:

1. En el panel de Wompi, coloca el negocio en **modo desarrollo**.
2. Por defecto, todas las transacciones de ese negocio se autorizan como exitosas y **no se cobran**.
3. Para simular un rechazo, envía el CVV `111` en un pago normal. Esto **no funciona con 3DS**. Tampoco aplica a `POST /TransaccionCompra/TokenizadaSin3Ds`, que aprueba el cobro aunque envíes `cvv: "111"` (verificado contra el API real): el CVV `111` solo declina a través de la interfaz de pago.
4. El flujo 3DS **solo funciona con el negocio en producción**: con el negocio en modo desarrollo, `POST /TransaccionCompra/3Ds` responde `400 AplicativoDebeEstarProductivo`.
5. Las transacciones de prueba no aparecen en los reportes del panel.

### Cómo detectar el modo desarrollo

No uses `esReal` para esto: en una verificación contra el API real (2026-09-27) con el negocio en modo desarrollo, las respuestas del API y el detalle de la transacción llegaron con **`esReal: true`** mientras el mensaje decía "Esta no es una transacción real…". El flag confiable es **`estaProductivo`** de `business.get()` (o `GET /Aplicativo`): vale `false` cuando el negocio está en desarrollo.

| Flag             | Dónde                                                             | ¿Confiable para detectar modo desarrollo?                         |
| ---------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------- |
| `estaProductivo` | `business.get()` / `GET /Aplicativo`, respuestas de `/EnlacePago` | **Sí**                                                            |
| `EsProductiva`   | Payload del webhook                                               | No verificado de forma independiente; no lo uses como única señal |
| `esReal`         | Respuestas del API y detalle de transacción                       | **No**: llegó `true` en modo desarrollo                           |

:::danger
Para decidir si una transacción es real, verifica `estaProductivo` del aplicativo antes de cobrar, no el flag `esReal` de la transacción.
:::

## 7. Webhooks: solo transacciones exitosas

Wompi notifica **únicamente transacciones exitosas** (aprobadas). No existen eventos de:

- transacción declinada o pendiente,
- reembolsos, anulaciones o disputas,
- ciclo de vida de suscripciones (creación, renovación, cancelación).

En el payload, `ResultadoTransaccion` llega como `ExitosaAprobada`. El parser de `@wompikit/webhooks` contempla otros valores por robustez, pero Wompi no los emite en la práctica.

Además:

- El webhook se firma con el encabezado `wompi_hash`: HMAC-SHA256 en hexadecimal del **body crudo**, usando el API Secret de tu aplicativo como llave.
- Responde `200` rápido. Wompi indica que existen reintentos de entrega, pero **no publica una política** (número de intentos ni intervalos). No dependas del webhook como única fuente de verdad: reconcilia con `GET /TransaccionCompra/{id}`.

## 8. El cobro tokenizado siempre requiere CVV

Tokenizar una tarjeta (`POST /Tokenizacion`) permite reutilizarla en cobros posteriores, pero **cada cobro sigue exigiendo el CVV** (`POST /TransaccionCompra/TokenizadaSin3Ds`). No existe un endpoint de cobro recurrente desatendido (sin CVV).

`transactions.createTokenized()` exige `cvv` como campo obligatorio (el DTO publicado en el OpenAPI no lo declara, pero el API real lo procesa). Para suscripciones usa `EnlacePagoRecurrente`: crea el enlace con `wompi.recurring.create()`, comparte `urlEnlace` y el cliente se afilia aceptando los términos manualmente. El cargo se ejecuta el `diaDePago` configurado.

## 9. Solo USD

Todos los montos del API están en dólares estadounidenses. Bitcoin se acepta como método de pago, pero se liquida en USD. No hay soporte multi-moneda.

## 10. Amex excluido en la ruta sin 3DS

El endpoint `POST /TransaccionCompra` valida que el número de tarjeta no empiece con `3` (`TarjetaDto.numeroTarjeta`), lo que excluye American Express en esa ruta. Si necesitas aceptar Amex, usa el flujo con 3DS o un enlace de pago.

## 11. Nequi, VISA Direct y el cobro sin 3DS requieren habilitación

Los endpoints `POST /TransaccionCompra/Nequi` y `POST /TransaccionCompra/visa-direct` existen en el OpenAPI, pero requieren habilitación previa por parte del soporte de Wompi. El SDK expone VISA Direct (`transactions.createVisaDirect()` y `transactions.cancelVisaDirect()`); Nequi sigue sin recurso en el SDK.

Lo mismo aplica a `POST /TransaccionCompra` (cobro directo sin 3DS): con un negocio sin habilitación responde `403` (verificado contra el API real). Si puedes elegir, usa el [flujo con 3DS](/es/guides/transactions#crear-una-transacción-con-3d-secure) o un [enlace de pago](/es/guides/payment-links).

## 12. `recurring.get()` responde 403 (observado en modo desarrollo)

En la verificación contra el API real (2026-09-27) con un aplicativo en modo desarrollo, `GET /EnlacePagoRecurrente/{id}` respondió **403 con body vacío**, aunque el enlace se había creado correctamente con `recurring.create()` (200) y el **listado** del módulo sí funciona. El endpoint existe en el OpenAPI y el SDK lo expone como `wompi.recurring.get()`.

Matiz honesto: el `403` puede ser específico de los permisos de ese aplicativo; Wompi no documenta este comportamiento, así que verifica el tuyo antes de asumir que lo comparte.

**Workaround**: usa `recurring.list()` (`GET /EnlacePagoRecurrente`), que devuelve los enlaces con `monto` y `diaDePago` **numéricos**. Los enlaces recién creados aparecen en la **última página**: el orden es ascendente por fecha de creación, así que pagina hasta el final para encontrarlos.

:::note
En los enlaces de pago el identificador de comercio no vuelve como `identificadorEnlaceComercio`: `GET /EnlacePago/{id}` lo devuelve en `nombreEnlace`, que es de donde `paymentLinks.update()` lo recupera (el PUT exige `nombreProducto` y `identificadorEnlaceComercio`).
:::

## 13. Los hosts de Wompi Guatemala y Panamá no existen

El SDK acepta `region: "sv" | "gt" | "pa"`, pero solo El Salvador tiene hosts reales. Verificado con `dig` el **2026-10-06**: `id.wompi.gt` e `id.wompi.pa` **no resuelven** (NXDOMAIN), y `api.wompi.gt` / `api.wompi.pa` responden desde CloudFront con `403` (son otro servicio, no esta API). Sin servidor de identidad no hay token, así que esas regiones no pueden autenticarse.

Por eso `getRegionEndpoints("gt" | "pa")` lanza `WompiError` con código `WOMPIKIT_CONFIG_INVALID` en lugar de devolver URLs que solo fallarían más tarde, y `isSupportedRegion(region)` / `RegionMetadata.supported` permiten consultarlo sin lanzar. Si algún día tienes hosts GT/PA funcionales, pasa **ambos** `apiBaseUrl` y `authBaseUrl` (o el `baseUrl` heredado) para seguir usándolos.

---

## Qué sí puedes hacer

| Necesidad                                      | Cómo resolverla                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| Cobrar con tarjeta sin manejar datos sensibles | [Enlaces de Pago](/es/guides/payment-links)                                            |
| Cobros recurrentes                             | [Pagos Recurrentes](/es/guides/recurring) con afiliación manual                        |
| Verificar que un pago fue exitoso              | [Webhooks](/es/guides/webhooks) + consulta de [Transacciones](/es/guides/transactions) |
| Probar la integración sin cobrar               | Modo desarrollo por negocio (ver arriba)                                               |
| Reconciliar ventas                             | `statistics.daily()` + exportes del panel                                              |
