---

title: Tokenización de tarjetas
description: Cómo convertir los datos de una tarjeta en un token con WompiKit y qué límites tiene.
---

La tokenización reemplaza los datos de una tarjeta por un token que el comercio puede guardar para cobros posteriores. En Wompi se realiza con `POST /Tokenizacion`, expuesto en `wompi.tokenization`.

:::caution
`POST /Tokenizacion` requiere el Client Secret del aplicativo. Haz la llamada desde tu servidor y nunca expongas el secreto en el navegador. Para cobrar en el navegador usa un enlace de pago o el checkout alojado.
:::

## Crear un token

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const token = await wompi.tokenization.create({
  numeroTarjeta: "4111111111111111",
  cvv: "123",
  mesVencimiento: 12,
  anioVencimiento: 2028,
  nombreEnTarjeta: "Carlos Martínez",
});

console.log("Token:", token.token);
console.log("Tarjeta:", token.tarjetaEnmascarada);
```

`create()` valida el cuerpo con Zod antes de enviarlo: número de 13 a 19 dígitos, CVV de 3 o 4, mes de 1 a 12 y año de 2024 en adelante. Devuelve `token` y `tarjetaEnmascarada`; cualquiera de los dos puede llegar como `null` si Wompi no lo entrega.

:::note
En una prueba contra la API real (2026-09-27), `POST /Tokenizacion` tardó unos 31 segundos. El SDK no reintenta automáticamente operaciones de escritura: si hay un timeout, consulta antes de repetir para no crear tokens duplicados.
:::

## Listar y eliminar tokens

```typescript
const page = await wompi.tokenization.list({ page: 1, pageSize: 20 });

for (const card of page.resultado ?? []) {
  console.log(card.tokenId, card.tarjetaEnmascarada);
}

await wompi.tokenization.delete("tok_123");
```

`list()` devuelve la respuesta paginada real de `GET /Tokenizacion` con los nombres en español que serializa la API (`tokenId`, `providerId`, `tarjetaEnmascarada`, `fechaCreacion`). `delete(tokenId)` llama a `DELETE /Tokenizacion/{tokenId}`; la especificación no define cuerpo de respuesta.

## Formulario en React

`@wompikit/react` incluye `WompiCardForm`, que valida el número (Luhn), el vencimiento y el CVV antes de llamar a `tokenization.create()`. `onSuccess` recibe el token y `onError` recibe el error.

```tsx
import { WompiCardForm, WompiProvider } from "@wompikit/react";

<WompiProvider clientId={clientId} clientSecret={clientSecret} locale="es">
  <WompiCardForm
    submitText="Tokenizar tarjeta"
    onSuccess={(token) => console.log(token.token)}
    onError={(error) => console.error(error.message)}
  />
</WompiProvider>;
```

:::danger
Pasar `clientSecret` a `WompiProvider` en el navegador expone el secreto. En producción, pasa un `client` conectado a tu backend o usa un enlace de pago o el checkout alojado.
:::

## Límites

- Cada cobro con tarjeta tokenizada vuelve a pedir el CVV: no existe un cobro recurrente desatendido con token (`transactions.createTokenized()` exige `cvv`). Para suscripciones se usa `EnlacePagoRecurrente` con afiliación del comprador; consulta [Pagos Recurrentes](/es/guides/recurring).
- La tokenización no reemplaza la verificación 3D Secure. Para cobrar con 3D Secure, consulta [Transacciones](/es/guides/transactions).
- Revisa [Limitaciones de la API de Wompi SV](/es/guides/limitations) para el detalle completo.
