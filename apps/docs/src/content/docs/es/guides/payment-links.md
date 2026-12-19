---

title: Enlaces de Pago (Payment Links)
description: Creación, consulta y gestión de enlaces de cobro con WompiKit.
---

Los **Enlaces de Pago** (`/EnlacePago`) son la forma más rápida de recibir pagos con Wompi sin manejar datos de tarjetas en tu servidor: Wompi genera una URL y un código QR con su propia interfaz de pago.

## Crear un Enlace de Pago

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const enlace = await wompi.paymentLinks.create({
  nombreProducto: "Curso de TypeScript Avanzado",
  monto: 49.0, // USD (mínimo 0.01). Omitirlo deja que el cliente escriba el monto.
  identificadorEnlaceComercio: "ORD-2026-0001", // Tu referencia interna
  infoProducto: {
    descripcionProducto: "Acceso completo de por vida y certificado de finalización",
    urlImagenProducto: "https://miapp.com/assets/curso.png",
  },
  configuracion: {
    urlRedirect: "https://miapp.com/ordenes/confirmacion",
    urlRetorno: "https://miapp.com/carrito",
    emailsNotificacion: "pagos@miapp.com",
  },
  vigencia: {
    fechaInicio: "2026-09-01T00:00:00Z",
    fechaFin: "2026-12-31T23:59:59Z",
  },
  limitesDeUso: { cantidadMaximaPagosExitosos: 100 },
});

console.log("Enlace creado con ID:", enlace.idEnlace);
console.log("URL de pago:", enlace.urlEnlace);
console.log("Código QR:", enlace.urlQrCodeEnlace);
```

### Campos de creación

| Campo                         | Tipo     | Requerido | Descripción                                                                                                                                                                                                                       |
| ----------------------------- | -------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nombreProducto`              | `string` | Sí        | Nombre del producto que se muestra al cliente (máx. 500).                                                                                                                                                                         |
| `monto`                       | `number` | No        | Monto en **dólares** (mínimo `0.01`). Si lo omites o envías `null`, el cliente escribe el monto.                                                                                                                                  |
| `identificadorEnlaceComercio` | `string` | No        | Tu referencia interna; se incluye en reportes y webhooks (máx. 500).                                                                                                                                                              |
| `infoProducto`                | `object` | No        | `descripcionProducto` y `urlImagenProducto` (URL pública de la imagen principal).                                                                                                                                                 |
| `configuracion`               | `object` | No        | `urlRedirect`, `urlRetorno`, `urlWebhook`, `esMontoEditable`, `esCantidadEditable`, `cantidadPorDefecto`, `duracionInterfazIntentoMinutos` (10–60), `emailsNotificacion`, `telefonosNotificacion`, `notificarTransaccionCliente`. |
| `vigencia`                    | `object` | No        | `fechaInicio` y `fechaFin` (ISO 8601).                                                                                                                                                                                            |
| `limitesDeUso`                | `object` | No        | `cantidadMaximaPagosExitosos` y `cantidadMaximaPagosFallidos`.                                                                                                                                                                    |
| `formaPago`                   | `object` | No        | `permitirTarjetaCreditoDebido`, `permitirPagoConPuntoAgricola`, `permitirPagoEnCuotasAgricola`, `permitirPagoEnBitcoin`, `permitePagoQuickPay`, `permitePagoNequi`.                                                               |
| `cantidadMaximaCuotas`        | `number` | No        | Cuotas máximas permitidas (1–12, 18, 24, 36).                                                                                                                                                                                     |
| `datosAdicionales`            | `object` | No        | Pares clave/valor incluidos en reportes y webhooks.                                                                                                                                                                               |
| `idGrupoTarjetas`             | `string` | No        | Restringe el enlace a un grupo de tarjetas del panel.                                                                                                                                                                             |
| `idAplicativo`                | `string` | No        | Aplicativo al que pertenece el enlace.                                                                                                                                                                                            |

:::caution
El API **ignora los campos desconocidos**: si envías `precio` (en centavos) no recibes un error, pero el enlace queda con `monto: null` y el cliente elige cuánto pagar. Usa siempre `monto` en dólares.
:::

---

## Consultar un Enlace de Pago por ID

```typescript
const enlace = await wompi.paymentLinks.getById("66");

console.log("Productivo:", enlace.estaProductivo);
console.log("Monto:", enlace.monto);
console.log("Descripción:", enlace.infoProducto.descripcionProducto);
```

`getById` es un alias de `wompi.paymentLinks.get(idEnlace)`.

---

## Listar Enlaces de Pago

```typescript
const lista = await wompi.paymentLinks.list({ page: 1, pageSize: 20 });

for (const item of lista.resultado ?? []) {
  console.log(`- ${item.nombreProducto}: ${item.monto} USD (${item.urlEnlace})`);
}
```

La respuesta es la lista paginada del API: `{ paginaActual, cantidadPorPagina, totalDeElementos, resultado, totalPaginas }`.

`list()` acepta además todos los filtros que documenta Wompi; los que no informes no se envían en la query:

```typescript
const activos = await wompi.paymentLinks.list({
  page: 1,
  pageSize: 20,
  activo: true, // Activo
  nombre: "Curso", // Nombre
  idAplicativo: "app_123", // IdAplicativo
  fechaInicioVigencia: "2026-01-01T00:00:00Z", // FechaInicioVigencia
  fechaFinVigencia: "2026-12-31T00:00:00Z", // FechaFinVigencia
  ids: [1, 2, 3], // Ids (se envía como "1,2,3")
});
```

---

## Actualizar un Enlace de Pago

```typescript
// `nombreProducto` e `identificadorEnlaceComercio` son obligatorios: el API
// rechaza un cuerpo parcial con 400. El identificador se recupera de `nombreEnlace`.
const enlace = await wompi.paymentLinks.get("66");

await wompi.paymentLinks.update("66", {
  nombreProducto: enlace.nombreProducto ?? "Curso de TypeScript Avanzado",
  identificadorEnlaceComercio: enlace.nombreEnlace ?? "curso-ts-2026",
  monto: 59.0, // USD
});
```

---

## Activar y Desactivar un Enlace

El API no expone un `DELETE` para enlaces de pago. Para dejar de cobrar con un enlace, desactívalo:

```typescript
// PUT /EnlacePago/{id}/desactivar
await wompi.paymentLinks.deactivate("enl_12345abcde");

// PUT /EnlacePago/{id}/activar
await wompi.paymentLinks.activate("enl_12345abcde");
```

---

## Imágenes del Enlace

```typescript
// Sube una imagen (POST /EnlacePago/{id}/imagen, multipart/form-data)
await wompi.paymentLinks.addImage("enl_12345abcde", archivo, { esPrincipal: true });

// Acepta Blob/File, Uint8Array, ArrayBuffer o una cadena base64:
await wompi.paymentLinks.addImage("enl_12345abcde", imagenBase64);

// Elimina la imagen (DELETE /EnlacePago/{id}/imagen)
await wompi.paymentLinks.removeImage("enl_12345abcde");
```

El cuerpo se envía como `multipart/form-data` con la parte binaria `imagen` (lo que declara el spec de Wompi) y `esPrincipal` viaja como parámetro de query para marcar la imagen como principal del enlace. Los enlaces **recurrentes** tienen sus propios endpoints de imagen:

```typescript
await wompi.recurring.addImage("enl_rec_123", archivo); // POST /EnlacePagoRecurrente/{id}/imagen
await wompi.recurring.removeImage("enl_rec_123"); // DELETE /EnlacePagoRecurrente/{id}/imagen
```

---

## Validar el Resultado del Pago

Cuando el cliente termina el pago, Wompi lo redirige a `urlRedirect` con parámetros de resultado (`idTransaccion`, `monto`, `hash`, …) y además envía un webhook si el pago fue exitoso. Valida siempre el parámetro `hash` antes de confiar en la URL y usa el webhook como fuente principal. El procedimiento está en [Webhooks y Firma Criptográfica](/es/guides/webhooks#validar-los-parámetros-de-la-url-de-redirect).

:::note
Wompi solo envía webhooks de transacciones exitosas. Si necesitas confirmar un pago que no llegó por webhook, consulta la [transacción por ID](/es/guides/transactions#consultar-una-transacción-por-id).
:::
