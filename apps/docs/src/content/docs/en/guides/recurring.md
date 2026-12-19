---

title: Recurring Payments & Subscriptions
description: Creating and managing recurring payment links with WompiKit.
---

The `wompi.recurring` module manages **Recurring Payment Links** (`/EnlacePagoRecurrente`): links your customers affiliate with once and that generate a charge on the day of the month you define.

:::caution
There is no unattended recurring charge initiated through the API: a charge on a tokenized card always requires the CVV. For subscriptions, use `EnlacePagoRecurrente` with **manual affiliation** by the customer (a one-time step accepting terms and conditions); from then on Wompi runs the monthly charge. See [Wompi SV API Limitations](/en/guides/limitations) for details.
:::

## Create a Recurring Link

Define the amount (in **dollars**, not cents), the charge day, and the service name:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const link = await wompi.recurring.create({
  nombre: "Pro Plan Monthly",
  monto: 29.99, // USD: the API works in dollars, not cents
  diaDePago: 15, // Charged on the 15th of every month
  descripcionProducto: "Full platform access for growing teams",
});

console.log("Recurring link ID:", link.idEnlace);
console.log("Affiliation URL for your customers:", link.urlEnlace);
```

:::note
The real DTO (`CrearEnlacePagoRecurrenteDto`) only accepts `nombre` (required), `monto` in **USD** (required), `diaDePago` (required, 1–31), `idAplicativo` and `descripcionProducto` (optional). There is no `precio` (cents), `urlRedirect` or periodicity. The SDK validates the body strictly, so a residual `precio` fails immediately instead of reaching Wompi (which ignores unknown fields).
:::

Share `link.urlEnlace` (or `link.urlQrCodeEnlace`) with your customers: the affiliation must be accepted manually because it is subject to the service terms and conditions.

---

## Retrieve and List Recurring Links

```typescript
// A single link by ID
const link = await wompi.recurring.get("enl_rec_123");

// Paginated list
const list = await wompi.recurring.list({ page: 1, pageSize: 20 });

for (const item of list.resultado ?? []) {
  console.log(`- ${item.nombre} (day ${item.diaDePago}): ${item.estaActivo}`);
}
```

:::danger
Verified against the live API (2026-09-27): `recurring.get()` (`GET /EnlacePagoRecurrente/{id}`) may answer `403` with an empty body for a development-mode application even though the link exists. If that happens, use `recurring.list()` and look for the link on the **last page** (the order is ascending by creation date). See [Wompi SV API Limitations](/en/guides/limitations).
:::

---

## Update a Recurring Link

The edit DTO requires `nombre` and `monto`; `diaDePago`, `idAplicativo` and `descripcionProducto` are optional:

```typescript
await wompi.recurring.update("enl_rec_123", {
  nombre: "Pro Plan Monthly (v2)",
  monto: 34.99, // USD
  diaDePago: 20,
});
```

---

## List a Link's Subscribers

```typescript
const subscribers = await wompi.recurring.subscribers("enl_rec_123", {
  page: 1,
  pageSize: 50,
});

for (const subscriber of subscribers) {
  console.log(subscriber.nombreSuscriptor, subscriber.estado, subscriber.diaPago);
}
```

---

## Deactivate a Recurring Link

```typescript
// POST /EnlacePagoRecurrente/{id}
await wompi.recurring.deactivate("enl_rec_123");
```

---

## What does not exist

| Missing capability                                             | Workaround                                              |
| -------------------------------------------------------------- | ------------------------------------------------------- |
| Plans with configurable periods (weekly, yearly, etc.)         | Only the `diaDePago` of each month is charged           |
| Free trials, proration, or dunning                             | Your own business logic; the API does not model them    |
| Recurring charge initiated through the API on a tokenized card | `EnlacePagoRecurrente` with manual customer affiliation |
| Subscription events via webhook                                | Webhooks only notify successful transactions            |

See [Wompi SV API Limitations](/en/guides/limitations) for the full list.
