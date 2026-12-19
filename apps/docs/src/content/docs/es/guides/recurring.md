---

title: Pagos Recurrentes y Suscripciones
description: Creación y gestión de enlaces de pago recurrentes con WompiKit.
---

El módulo `wompi.recurring` gestiona **Enlaces de Pago Recurrentes** (`/EnlacePagoRecurrente`): enlaces que tus clientes se afilian una vez y que generan un cargo el día del mes que definas.

:::caution
No existe cobro recurrente desatendido iniciado por API: un cobro con tarjeta tokenizada siempre exige el CVV. Para suscripciones se usa `EnlacePagoRecurrente` con **afiliación manual** del cliente (una sola vez, aceptando términos y condiciones); a partir de ahí Wompi ejecuta el cargo mensual. Consulta [Limitaciones de la API de Wompi SV](/es/guides/limitations) para el detalle.
:::

## Crear un Enlace Recurrente

Define el monto (en **dólares**, no centavos), el día de cobro y el nombre del servicio:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const enlace = await wompi.recurring.create({
  nombre: "Plan Pro Mensual",
  monto: 29.99, // USD: el API trabaja en dólares, no en centavos
  diaDePago: 15, // Se cobra el día 15 de cada mes
  descripcionProducto: "Acceso completo a la plataforma para empresas",
});

console.log("ID del enlace recurrente:", enlace.idEnlace);
console.log("URL para afiliar a tus clientes:", enlace.urlEnlace);
```

:::note
El DTO real (`CrearEnlacePagoRecurrenteDto`) solo acepta `nombre` (obligatorio), `monto` en **USD** (obligatorio), `diaDePago` (obligatorio, 1–31), `idAplicativo` y `descripcionProducto` (opcionales). No existen `precio` (centavos), `urlRedirect` ni periodicidad. El SDK valida el cuerpo de forma estricta, así que un `precio` residual falla de inmediato en vez de llegar a Wompi (que ignora los campos desconocidos).
:::

Comparte `enlace.urlEnlace` (o `enlace.urlQrCodeEnlace`) con tus clientes: la afiliación debe aceptarse manualmente porque está sujeta a términos y condiciones del servicio.

---

## Consultar y Listar Enlaces Recurrentes

```typescript
// Un enlace por su ID
const enlace = await wompi.recurring.get("enl_rec_123");

// Listado paginado
const lista = await wompi.recurring.list({ page: 1, pageSize: 20 });

for (const item of lista.resultado ?? []) {
  console.log(`- ${item.nombre} (día ${item.diaDePago}): ${item.estaActivo}`);
}
```

:::danger
Verificado contra el API real (2026-09-27): `recurring.get()` (`GET /EnlacePagoRecurrente/{id}`) puede responder `403` sin body con un aplicativo en modo desarrollo aunque el enlace exista. Si te ocurre, usa `recurring.list()` y busca el enlace en la **última página** (el orden es ascendente por fecha de creación). Ver [Limitaciones de la API de Wompi SV](/es/guides/limitations).
:::

---

## Actualizar un Enlace Recurrente

El DTO de edición exige `nombre` y `monto`; `diaDePago`, `idAplicativo` y `descripcionProducto` son opcionales:

```typescript
await wompi.recurring.update("enl_rec_123", {
  nombre: "Plan Pro Mensual (v2)",
  monto: 34.99, // USD
  diaDePago: 20,
});
```

---

## Ver los Suscriptores de un Enlace

```typescript
const suscriptores = await wompi.recurring.subscribers("enl_rec_123", {
  page: 1,
  pageSize: 50,
});

for (const suscriptor of suscriptores) {
  console.log(suscriptor.nombreSuscriptor, suscriptor.estado, suscriptor.diaPago);
}
```

---

## Desactivar un Enlace Recurrente

```typescript
// POST /EnlacePagoRecurrente/{id}
await wompi.recurring.deactivate("enl_rec_123");
```

---

## Qué no existe

| Capacidad ausente                                           | Alternativa                                              |
| ----------------------------------------------------------- | -------------------------------------------------------- |
| Planes con periodicidad configurable (semanal, anual, etc.) | Solo se cobra el `diaDePago` de cada mes                 |
| Pruebas gratuitas, prorrateo o dunning                      | Lógica de negocio propia; el API no los modela           |
| Cobro recurrente iniciado por API con tarjeta tokenizada    | `EnlacePagoRecurrente` con afiliación manual del cliente |
| Eventos de suscripción por webhook                          | Los webhooks solo notifican transacciones exitosas       |

Ver [Limitaciones de la API de Wompi SV](/es/guides/limitations) para la lista completa.
