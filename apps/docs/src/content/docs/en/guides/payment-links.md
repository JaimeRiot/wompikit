---

title: Payment Links
description: Creating, retrieving, and managing checkout links with WompiKit.
---

**Payment Links** (`/EnlacePago`) are the fastest way to accept Wompi payments without handling card data on your server: Wompi generates a URL and a QR code backed by its own hosted checkout.

## Create a Payment Link

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const link = await wompi.paymentLinks.create({
  nombreProducto: "Advanced TypeScript Masterclass",
  monto: 49.0, // USD (minimum 0.01). Omit it to let the payer type the amount.
  identificadorEnlaceComercio: "ORD-2026-0001", // Your internal reference
  infoProducto: {
    descripcionProducto: "Full lifetime access with certificate",
    urlImagenProducto: "https://myapp.com/assets/course.png",
  },
  configuracion: {
    urlRedirect: "https://myapp.com/orders/success",
    urlRetorno: "https://myapp.com/cart",
    emailsNotificacion: "payments@myapp.com",
  },
  vigencia: {
    fechaInicio: "2026-09-01T00:00:00Z",
    fechaFin: "2026-12-31T23:59:59Z",
  },
  limitesDeUso: { cantidadMaximaPagosExitosos: 100 },
});

console.log("Link ID:", link.idEnlace);
console.log("Payment URL:", link.urlEnlace);
console.log("QR code:", link.urlQrCodeEnlace);
```

### Creation fields

| Field                         | Type     | Required | Description                                                                                                                                                                                                                       |
| ----------------------------- | -------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nombreProducto`              | `string` | Yes      | Product name shown to the customer (max 500).                                                                                                                                                                                     |
| `monto`                       | `number` | No       | Amount in **dollars** (minimum `0.01`). If omitted or `null`, the payer types the amount.                                                                                                                                         |
| `identificadorEnlaceComercio` | `string` | No       | Your internal reference; included in reports and webhooks (max 500).                                                                                                                                                              |
| `infoProducto`                | `object` | No       | `descripcionProducto` and `urlImagenProducto` (public URL of the main image).                                                                                                                                                     |
| `configuracion`               | `object` | No       | `urlRedirect`, `urlRetorno`, `urlWebhook`, `esMontoEditable`, `esCantidadEditable`, `cantidadPorDefecto`, `duracionInterfazIntentoMinutos` (10–60), `emailsNotificacion`, `telefonosNotificacion`, `notificarTransaccionCliente`. |
| `vigencia`                    | `object` | No       | `fechaInicio` and `fechaFin` (ISO 8601).                                                                                                                                                                                          |
| `limitesDeUso`                | `object` | No       | `cantidadMaximaPagosExitosos` and `cantidadMaximaPagosFallidos`.                                                                                                                                                                  |
| `formaPago`                   | `object` | No       | `permitirTarjetaCreditoDebido`, `permitirPagoConPuntoAgricola`, `permitirPagoEnCuotasAgricola`, `permitirPagoEnBitcoin`, `permitePagoQuickPay`, `permitePagoNequi`.                                                               |
| `cantidadMaximaCuotas`        | `number` | No       | Maximum installments allowed (1–12, 18, 24, 36).                                                                                                                                                                                  |
| `datosAdicionales`            | `object` | No       | Key/value pairs included in reports and webhooks.                                                                                                                                                                                 |
| `idGrupoTarjetas`             | `string` | No       | Restricts the link to a card group from the panel.                                                                                                                                                                                |
| `idAplicativo`                | `string` | No       | Application the link belongs to.                                                                                                                                                                                                  |

:::caution
The API **ignores unknown fields**: sending `precio` (in cents) raises no error, but the link ends up with `monto: null` and the payer chooses how much to pay. Always use `monto` in dollars.
:::

---

## Fetch a Payment Link by ID

```typescript
const link = await wompi.paymentLinks.getById("66");

console.log("Productive:", link.estaProductivo);
console.log("Amount:", link.monto);
console.log("Description:", link.infoProducto.descripcionProducto);
```

`getById` is an alias of `wompi.paymentLinks.get(idEnlace)`.

---

## List Payment Links

```typescript
const list = await wompi.paymentLinks.list({ page: 1, pageSize: 20 });

for (const item of list.resultado ?? []) {
  console.log(`- ${item.nombreProducto}: ${item.monto} USD (${item.urlEnlace})`);
}
```

The response is the API's paged list: `{ paginaActual, cantidadPorPagina, totalDeElementos, resultado, totalPaginas }`.

`list()` also accepts every filter Wompi documents; the ones you leave unset are not sent in the query:

```typescript
const active = await wompi.paymentLinks.list({
  page: 1,
  pageSize: 20,
  activo: true, // Activo
  nombre: "Curso", // Nombre
  idAplicativo: "app_123", // IdAplicativo
  fechaInicioVigencia: "2026-01-01T00:00:00Z", // FechaInicioVigencia
  fechaFinVigencia: "2026-12-31T00:00:00Z", // FechaFinVigencia
  ids: [1, 2, 3], // Ids (sent as "1,2,3")
});
```

---

## Update a Payment Link

```typescript
// `nombreProducto` and `identificadorEnlaceComercio` are required: the API
// rejects a partial body with 400. The identifier comes from `nombreEnlace`.
const link = await wompi.paymentLinks.get("66");

await wompi.paymentLinks.update("66", {
  nombreProducto: link.nombreProducto ?? "Advanced TypeScript Masterclass",
  identificadorEnlaceComercio: link.nombreEnlace ?? "ts-masterclass-2026",
  monto: 59.0, // USD
});
```

---

## Activate and Deactivate a Link

The API exposes no `DELETE` for payment links. To stop charging with a link, deactivate it:

```typescript
// PUT /EnlacePago/{id}/desactivar
await wompi.paymentLinks.deactivate("enl_12345abcde");

// PUT /EnlacePago/{id}/activar
await wompi.paymentLinks.activate("enl_12345abcde");
```

---

## Link Images

```typescript
// Upload an image (POST /EnlacePago/{id}/imagen, multipart/form-data)
await wompi.paymentLinks.addImage("enl_12345abcde", file, { esPrincipal: true });

// Accepts a Blob/File, Uint8Array, ArrayBuffer or a base64 string:
await wompi.paymentLinks.addImage("enl_12345abcde", base64Image);

// Remove the image (DELETE /EnlacePago/{id}/imagen)
await wompi.paymentLinks.removeImage("enl_12345abcde");
```

The body is sent as `multipart/form-data` with the binary `imagen` part (what Wompi's spec declares) and `esPrincipal` travels as a query parameter to mark the image as the link's main one. **Recurring** links have their own image endpoints:

```typescript
await wompi.recurring.addImage("enl_rec_123", file); // POST /EnlacePagoRecurrente/{id}/imagen
await wompi.recurring.removeImage("enl_rec_123"); // DELETE /EnlacePagoRecurrente/{id}/imagen
```

---

## Validate the Payment Result

When the customer finishes paying, Wompi redirects them to `urlRedirect` with result parameters (`idTransaccion`, `monto`, `hash`, …) and also sends a webhook if the payment succeeded. Always validate the `hash` parameter before trusting the URL, and use the webhook as the primary source. The procedure is documented in [Webhooks & Cryptographic Verification](/en/guides/webhooks#validating-redirect-url-parameters).

:::note
Wompi only sends webhooks for successful transactions. If you need to confirm a payment that never arrived by webhook, look up the [transaction by ID](/en/guides/transactions#retrieve-a-transaction-by-id).
:::
