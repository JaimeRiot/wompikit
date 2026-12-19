---

title: Transactions
description: Transaction lookups, direct charges, and the 3D Secure flow with WompiKit.
---

The `wompi.transactions` module covers `/TransaccionCompra`: transaction lookups, listings, direct charges (no 3DS), and 3D Secure charges.

## Retrieve a Transaction by ID

When you receive a webhook or a transaction ID in the redirect URL, you can query the current status directly from the Wompi API:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const tx = await wompi.transactions.getById("0abac760-e642-46e0-b658-0f526957b88a");

console.log("Result:", tx.resultadoTransaccion);
console.log("Amount:", tx.monto);
console.log("Payment method:", tx.formaPago);
console.log("Auth code:", tx.codigoAutorizacion);
console.log("Real transaction?:", tx.esReal);
console.log("Approved?:", tx.esAprobada);
```

`getById` is an alias of `wompi.transactions.get(idTransaccion)`.

---

## List Transactions

```typescript
const list = await wompi.transactions.list({ page: 1, pageSize: 20 });

for (const tx of list.resultado ?? []) {
  console.log(tx.idTransaccion, tx.resultadoTransaccion, tx.monto);
}
```

The response is the API's paged list: `{ paginaActual, cantidadPorPagina, totalDeElementos, resultado, totalPaginas }`.

`list()` accepts every documented filter; the ones you leave unset are not sent. The API exposes **no** `idExterno` filter (it only returns it in the response):

```typescript
const charges = await wompi.transactions.list({
  page: 1,
  pageSize: 20,
  fechaInicio: "2026-01-01T00:00:00Z",
  fechaFin: "2026-02-01T00:00:00Z",
  resultadoTransaccion: 0, // 0 approved, 1 declined, 2 failed
  formaPago: 0, // 0 PagoNormal, 1 Puntos, 2 Cuotas, 3 Bitcoin, 4 QuickPay
  emailCliente: "customer@example.com",
  montoInicial: 10,
  montoFinal: 100,
});
```

:::note
Transactions created in **development mode do not appear** in this listing (they do in `transactions.get(id)`, the email and the webhook). This is Wompi-documented behavior, not an SDK bug.
:::

---

## Transaction Results

The `ResultadoTransaccion` type in `@wompikit/types` defines four values:

| Result             | Meaning                                           | Recommended action                                 |
| ------------------ | ------------------------------------------------- | -------------------------------------------------- |
| `ExitosaAprobada`  | The charge was approved.                          | Fulfill the order or grant subscription access.    |
| `ExitosaDeclinada` | The transaction was declined by the issuing bank. | Prompt the user for an alternative payment method. |
| `Fallida`          | Technical gateway or banking network error.       | Log the incident and retry with `idExterno`.       |
| `Pendiente`        | The transaction has no final result yet.          | Wait for the webhook or query it by ID again.      |

:::note
**Spec vs live API discrepancy:** the OpenAPI spec declares `resultadoTransaccion` and `formaPago` as integers, but the detail endpoint (`GET /TransaccionCompra/{id}`) and the listing return them as **strings** (`"ExitosaAprobada"`, `"PagoNormal"`) — verified against the live API. That is why `TransactionDetail` and `TransactionOutput` use `ResultadoTransaccionApi` / `FormaPagoApi`, which accept both representations; normalize them with `normalizeResultadoTransaccion()` from `@wompikit/react`. Numeric codes remain valid where the spec declares them as input (`qr.finalize`, `transactions.create`).
:::

---

## Create a Purchase Transaction (no 3DS)

:::danger
`POST /TransaccionCompra` is **not protected by 3D Secure** and is only available upon special request through Wompi support. If you can choose, use the [3DS flow](#create-a-transaction-with-3d-secure) or a [payment link](/en/guides/payment-links).
:::

The API contract is:

```json
{
  "tarjetaCreditoDebido": {
    "numeroTarjeta": "4111111111111111",
    "cvv": "123",
    "mesVencimiento": 12,
    "anioVencimiento": 2030
  },
  "monto": 25.5,
  "emailCliente": "customer@example.com",
  "nombreCliente": "Jane Doe",
  "formaPago": 0,
  "configuracion": {
    "urlWebhook": "https://myapp.com/api/webhooks",
    "notificarTransaccionCliente": true
  },
  "datosAdicionales": { "orderId": "ORD-1001" },
  "cantidadCuotas": 1,
  "idExterno": "ORD-1001"
}
```

| Field                  | Required    | Description                                                                                                                                     |
| ---------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `tarjetaCreditoDebido` | Conditional | Object with `numeroTarjeta`, `cvv`, `mesVencimiento`, and `anioVencimiento`. The number cannot start with `3` (Amex is excluded on this route). |
| `monto`                | Yes         | Amount in dollars, greater than `0.01`.                                                                                                         |
| `emailCliente`         | Yes         | Customer email for notifications.                                                                                                               |
| `nombreCliente`        | Yes         | Customer name.                                                                                                                                  |
| `formaPago`            | No          | `0` = PagoNormal, `1` = Puntos, `2` = Cuotas, `3` = Bitcoin, `4` = QuickPay.                                                                    |
| `configuracion`        | No          | Transaction notifications and webhook (see table below).                                                                                        |
| `datosAdicionales`     | No          | Key/value pairs included in reports and webhooks.                                                                                               |
| `cantidadCuotas`       | No          | Number of installments when `formaPago` is `Cuotas`.                                                                                            |
| `idExterno`            | No          | Your own identifier (max 50 characters) for reconciliation.                                                                                     |
| `idGrupoTarjetas`      | No          | Restricts the transaction to a card group from the panel.                                                                                       |

The response (`CrearTransaccionCompraOutput`) includes `idTransaccion`, `esReal`, `esAprobada`, `codigoAutorizacion`, `mensaje`, `formaPago`, `monto`, and `idExterno`.

:::note
`wompi.transactions.create(input)` accepts the API contract (`CreateTransactionInput`): `tarjetaCreditoDebido`, `monto`, `emailCliente`, `nombreCliente`, and the optional `formaPago`, `configuracion`, `datosAdicionales`, `cantidadCuotas`, `idExterno`, and `idGrupoTarjetas`. It requires enablement by support.
:::

### The `configuracion` object

| Field                         | Description                                                         |
| ----------------------------- | ------------------------------------------------------------------- |
| `emailsNotificacion`          | Comma-separated emails notified about the transaction.              |
| `urlWebhook`                  | Transaction-specific webhook (invoked only if the charge succeeds). |
| `telefonosNotificacion`       | Comma-separated phone numbers for notifications.                    |
| `notificarTransaccionCliente` | Whether Wompi emails the customer after a successful payment.       |

---

## Create a Transaction with 3D Secure

The 3DS flow is the recommended path for direct card charges:

1. From your backend, call `POST /TransaccionCompra/3Ds` and take `urlCompletarPago3Ds` from the response.
2. Redirect the payer's browser to that URL so they can complete the 3D Secure verification.
3. Confirm the result via [webhook](/en/guides/webhooks) or by validating the redirect URL parameters (including the `hash`).

```json
{
  "tarjetaCreditoDebido": {
    "numeroTarjeta": "4111111111111111",
    "cvv": "123",
    "mesVencimiento": 12,
    "anioVencimiento": 2030
  },
  "monto": 25.5,
  "urlRedirect": "https://myapp.com/payment/result",
  "nombre": "Jane",
  "apellido": "Doe",
  "email": "customer@example.com",
  "ciudad": "San Salvador",
  "direccion": "1st Street, house 2",
  "idPais": "SV",
  "idRegion": "SV-SS",
  "codigoPostal": "1101",
  "telefono": "70000000",
  "datosAdicionales": { "orderId": "ORD-1001" }
}
```

| Field                                 | Required    | Description                                                                                                           |
| ------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------- |
| `tarjetaCreditoDebido`                | Conditional | Card data (`numeroTarjeta`, `cvv`, `mesVencimiento`, `anioVencimiento`) or `datosTarjetaTokenizada` (`cvv`, `token`). |
| `monto`                               | Yes         | Amount in dollars, greater than `0.01`.                                                                               |
| `urlRedirect`                         | Yes         | URL the payer is redirected to when finished.                                                                         |
| `nombre`, `apellido`                  | Yes         | Customer first and last names.                                                                                        |
| `email`                               | Yes         | Customer email.                                                                                                       |
| `ciudad`, `direccion`, `codigoPostal` | Yes         | Customer billing details.                                                                                             |
| `idPais`, `idRegion`                  | Yes         | ISO codes for country and region; fetch them with `wompi.regions.list()`.                                             |
| `telefono`                            | Yes         | Customer phone (digits only).                                                                                         |
| `configuracion`                       | No          | Same as the non-3DS transaction.                                                                                      |
| `datosAdicionales`                    | No          | Key/value pairs included in reports and webhooks.                                                                     |
| `idExterno`                           | No          | Your own identifier (max 50 characters) for reconciliation.                                                           |

The response (`CrearTransaccion3dsOutputDto`) includes `idTransaccion`, `esReal`, `urlCompletarPago3Ds`, `monto`, and `idExterno`.

:::note
`wompi.transactions.create3DS(input)` accepts the API contract (`Create3DSTransactionInput`): billing fields, `monto`, `urlRedirect`, and **one** of `tarjetaCreditoDebido` or `datosTarjetaTokenizada`. The response (`Create3DSTransactionOutput`) includes `urlCompletarPago3Ds`.
:::

---

## Refunds and Voids

The Wompi El Salvador API **exposes no card refunds or voids**. Refunds are handled manually from the Wompi panel, and the only available void (`PUT /TransaccionCompra/visa-direct/{idTransaccion}/anular`) applies to VISA Direct only and requires support enablement.

See [Wompi SV API Limitations](/en/guides/limitations#1-no-refund-or-card-void-api) for details and workarounds.
