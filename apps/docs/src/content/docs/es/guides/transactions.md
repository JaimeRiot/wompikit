---

title: Transacciones
description: Consulta de transacciones, creación directa y flujo 3D Secure con WompiKit.
---

El módulo `wompi.transactions` cubre `/TransaccionCompra`: consulta de transacciones, listado, creación directa (sin 3DS) y creación con 3D Secure.

## Consultar una Transacción por ID

Cuando recibes un webhook o un identificador de transacción en la URL de redirección, puedes consultar el estado actualizado directamente contra la API de Wompi:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const transaccion = await wompi.transactions.getById("0abac760-e642-46e0-b658-0f526957b88a");

console.log("Resultado:", transaccion.resultadoTransaccion);
console.log("Monto:", transaccion.monto);
console.log("Forma de pago:", transaccion.formaPago);
console.log("Código de autorización:", transaccion.codigoAutorizacion);
console.log("¿Transacción real?:", transaccion.esReal);
console.log("¿Aprobada?:", transaccion.esAprobada);
```

`getById` es un alias de `wompi.transactions.get(idTransaccion)`.

---

## Listar Transacciones

```typescript
const lista = await wompi.transactions.list({ page: 1, pageSize: 20 });

for (const tx of lista.resultado ?? []) {
  console.log(tx.idTransaccion, tx.resultadoTransaccion, tx.monto);
}
```

La respuesta es la lista paginada del API: `{ paginaActual, cantidadPorPagina, totalDeElementos, resultado, totalPaginas }`.

`list()` acepta todos los filtros documentados; los que no informes no se envían. El API **no** ofrece filtro por `idExterno` (solo lo devuelve en la respuesta):

```typescript
const cobros = await wompi.transactions.list({
  page: 1,
  pageSize: 20,
  fechaInicio: "2026-01-01T00:00:00Z",
  fechaFin: "2026-02-01T00:00:00Z",
  resultadoTransaccion: 0, // 0 aprobada, 1 declinada, 2 fallida
  formaPago: 0, // 0 PagoNormal, 1 Puntos, 2 Cuotas, 3 Bitcoin, 4 QuickPay
  emailCliente: "cliente@ejemplo.com",
  montoInicial: 10,
  montoFinal: 100,
});
```

:::note
Las transacciones creadas en **modo desarrollo no aparecen** en este listado (sí en `transactions.get(id)`, en el correo y en el webhook). Es comportamiento documentado por Wompi, no un fallo del SDK.
:::

---

## Posibles Resultados de una Transacción

El tipo `ResultadoTransaccion` de `@wompikit/types` define cuatro valores:

| Resultado          | Significado                                       | Acción recomendada                                   |
| ------------------ | ------------------------------------------------- | ---------------------------------------------------- |
| `ExitosaAprobada`  | El cobro fue aprobado.                            | Entregar el producto o activar la suscripción.       |
| `ExitosaDeclinada` | La transacción fue declinada por el banco emisor. | Pedir al cliente otro método de pago.                |
| `Fallida`          | Error técnico en la pasarela o la red bancaria.   | Registrar el incidente y reintentar con `idExterno`. |
| `Pendiente`        | La transacción aún no tiene resultado definitivo. | Esperar el webhook o volver a consultar por ID.      |

:::note
**Discrepancia spec vs API real:** el OpenAPI declara `resultadoTransaccion` y `formaPago` como enteros, pero el detalle (`GET /TransaccionCompra/{id}`) y el listado los devuelven como **strings** (`"ExitosaAprobada"`, `"PagoNormal"`) — verificado contra el API real. Por eso `TransactionDetail` y `TransactionOutput` usan `ResultadoTransaccionApi` / `FormaPagoApi`, que aceptan ambas representaciones; normalízalas con `normalizeResultadoTransaccion()` de `@wompikit/react`. Los códigos numéricos siguen vigentes donde el spec los declara como entrada (`qr.finalize`, `transactions.create`).
:::

---

## Crear una Transacción de Compra (sin 3DS)

:::danger
`POST /TransaccionCompra` **no está protegido con 3D Secure** y solo está disponible bajo solicitud especial a través del soporte de Wompi. Si puedes elegir, usa el [flujo con 3DS](#crear-una-transacción-con-3d-secure) o un [enlace de pago](/es/guides/payment-links).
:::

El contrato del API es:

```json
{
  "tarjetaCreditoDebido": {
    "numeroTarjeta": "4111111111111111",
    "cvv": "123",
    "mesVencimiento": 12,
    "anioVencimiento": 2030
  },
  "monto": 25.5,
  "emailCliente": "cliente@ejemplo.com",
  "nombreCliente": "Ana Pérez",
  "formaPago": 0,
  "configuracion": {
    "urlWebhook": "https://miapp.com/api/webhooks",
    "notificarTransaccionCliente": true
  },
  "datosAdicionales": { "ordenId": "ORD-1001" },
  "cantidadCuotas": 1,
  "idExterno": "ORD-1001"
}
```

| Campo                  | Requerido   | Descripción                                                                                                                               |
| ---------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `tarjetaCreditoDebido` | Condicional | Objeto con `numeroTarjeta`, `cvv`, `mesVencimiento` y `anioVencimiento`. El número no puede iniciar con `3` (Amex excluido en esta ruta). |
| `monto`                | Sí          | Monto en dólares, mayor a `0.01`.                                                                                                         |
| `emailCliente`         | Sí          | Correo del cliente para notificaciones.                                                                                                   |
| `nombreCliente`        | Sí          | Nombre del cliente.                                                                                                                       |
| `formaPago`            | No          | `0` = PagoNormal, `1` = Puntos, `2` = Cuotas, `3` = Bitcoin, `4` = QuickPay.                                                              |
| `configuracion`        | No          | Notificaciones y webhook de la transacción (ver tabla abajo).                                                                             |
| `datosAdicionales`     | No          | Pares clave/valor que se incluyen en reportes y webhooks.                                                                                 |
| `cantidadCuotas`       | No          | Número de cuotas cuando `formaPago` es `Cuotas`.                                                                                          |
| `idExterno`            | No          | Identificador propio (máx. 50 caracteres) para reconciliación.                                                                            |
| `idGrupoTarjetas`      | No          | Restringe la transacción a un grupo de tarjetas del panel.                                                                                |

La respuesta (`CrearTransaccionCompraOutput`) incluye `idTransaccion`, `esReal`, `esAprobada`, `codigoAutorizacion`, `mensaje`, `formaPago`, `monto` e `idExterno`.

:::note
`wompi.transactions.create(input)` acepta el contrato del API (`CreateTransactionInput`): `tarjetaCreditoDebido`, `monto`, `emailCliente`, `nombreCliente` y los campos opcionales `formaPago`, `configuracion`, `datosAdicionales`, `cantidadCuotas`, `idExterno` e `idGrupoTarjetas`. Requiere habilitación por soporte.
:::

### Objeto `configuracion`

| Campo                         | Descripción                                                              |
| ----------------------------- | ------------------------------------------------------------------------ |
| `emailsNotificacion`          | Correos separados por coma que reciben notificación de la transacción.   |
| `urlWebhook`                  | Webhook específico para esta transacción (se invoca solo si es exitosa). |
| `telefonosNotificacion`       | Teléfonos separados por coma para notificaciones.                        |
| `notificarTransaccionCliente` | Si Wompi envía un correo al cliente tras un pago exitoso.                |

---

## Crear una Transacción con 3D Secure

El flujo con 3DS es el recomendado para cobros directos con tarjeta:

1. Desde tu backend, invoca `POST /TransaccionCompra/3Ds` y toma `urlCompletarPago3Ds` de la respuesta.
2. Redirige el navegador del pagador a esa URL para que complete la verificación 3D Secure.
3. Confirma el resultado por [webhook](/es/guides/webhooks) o validando los parámetros de la URL de redirect (incluido el `hash`).

```json
{
  "tarjetaCreditoDebido": {
    "numeroTarjeta": "4111111111111111",
    "cvv": "123",
    "mesVencimiento": 12,
    "anioVencimiento": 2030
  },
  "monto": 25.5,
  "urlRedirect": "https://miapp.com/pago/resultado",
  "nombre": "Ana",
  "apellido": "Pérez",
  "email": "cliente@ejemplo.com",
  "ciudad": "San Salvador",
  "direccion": "Calle 1, casa 2",
  "idPais": "SV",
  "idRegion": "SV-SS",
  "codigoPostal": "1101",
  "telefono": "70000000",
  "datosAdicionales": { "ordenId": "ORD-1001" }
}
```

| Campo                                 | Requerido   | Descripción                                                                                                                    |
| ------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `tarjetaCreditoDebido`                | Condicional | Datos de la tarjeta (`numeroTarjeta`, `cvv`, `mesVencimiento`, `anioVencimiento`) o `datosTarjetaTokenizada` (`cvv`, `token`). |
| `monto`                               | Sí          | Monto en dólares, mayor a `0.01`.                                                                                              |
| `urlRedirect`                         | Sí          | URL a la que se redirige al pagador al terminar.                                                                               |
| `nombre`, `apellido`                  | Sí          | Nombres y apellidos del cliente.                                                                                               |
| `email`                               | Sí          | Correo del cliente.                                                                                                            |
| `ciudad`, `direccion`, `codigoPostal` | Sí          | Datos de facturación del cliente.                                                                                              |
| `idPais`, `idRegion`                  | Sí          | Códigos ISO del país y la región; consúltalos con `wompi.regions.list()`.                                                      |
| `telefono`                            | Sí          | Teléfono del cliente (solo dígitos).                                                                                           |
| `configuracion`                       | No          | Igual que en la transacción sin 3DS.                                                                                           |
| `datosAdicionales`                    | No          | Pares clave/valor incluidos en reportes y webhooks.                                                                            |
| `idExterno`                           | No          | Identificador propio (máx. 50 caracteres) para reconciliación.                                                                 |

La respuesta (`CrearTransaccion3dsOutputDto`) incluye `idTransaccion`, `esReal`, `urlCompletarPago3Ds`, `monto` e `idExterno`.

:::note
`wompi.transactions.create3DS(input)` acepta el contrato del API (`Create3DSTransactionInput`): datos de facturación, `monto`, `urlRedirect` y **una** de `tarjetaCreditoDebido` o `datosTarjetaTokenizada`. La respuesta (`Create3DSTransactionOutput`) incluye `urlCompletarPago3Ds`.
:::

---

## Reembolsos y Anulaciones

El API de Wompi El Salvador **no expone reembolsos ni anulaciones de tarjeta**. Los reembolsos se gestionan manualmente desde el panel de Wompi y la única anulación disponible (`PUT /TransaccionCompra/visa-direct/{idTransaccion}/anular`) aplica solo a VISA Direct y requiere habilitación por soporte.

Consulta [Limitaciones de la API de Wompi SV](/es/guides/limitations#1-sin-api-de-reembolsos-ni-anulaciones-de-tarjeta) para el detalle y las alternativas.
