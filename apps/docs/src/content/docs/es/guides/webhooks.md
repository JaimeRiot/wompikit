---

title: Webhooks y Firma Criptográfica
description: Recepción segura de notificaciones de pago con validación HMAC y verificación de la URL de redirect.
---

Los webhooks son la vía principal para enterarte de que un pago se completó. Wompi envía una petición HTTP POST a la URL configurada en tu aplicativo (o en la `configuracion` de un enlace o transacción) cuando una **transacción es exitosa**.

:::caution
Wompi **solo notifica transacciones exitosas**. No existen webhooks de transacciones declinadas, pendientes, reembolsos, disputas ni eventos de suscripciones. Consulta [Limitaciones de la API de Wompi SV](/es/guides/limitations#7-webhooks-solo-transacciones-exitosas).
:::

## Payload del Webhook

```json
{
  "IdCuenta": "980b36e6-15ab-463f-4444-ada3e396fe48",
  "FechaTransaccion": "2026-03-10T21:27:03.3403497-06:00",
  "Monto": 25.5,
  "ModuloUtilizado": "BotonPago",
  "FormaPagoUtilizada": "PagoNormal",
  "IdTransaccion": "2bedafea-0924-49f0-927d-8c638e193990",
  "ResultadoTransaccion": "ExitosaAprobada",
  "CodigoAutorizacion": "ba7dbfd3-50d1-403c-bbfd-d3be5dc766f8",
  "IdIntentoPago": "c6e10505-cada-4ae7-9892-d8786b7f455f",
  "Cantidad": 1,
  "EsProductiva": false,
  "Aplicativo": { "Nombre": "Mi Tienda", "Url": "https://mitienda.com", "Id": "d432aef2-..." },
  "EnlacePago": {
    "Id": 66,
    "IdentificadorEnlaceComercio": "ORD-1001",
    "NombreProducto": "Camisa Azul"
  },
  "cliente": { "Nombre": "Ana Pérez", "Email": "ana@ejemplo.com" }
}
```

- `EsProductiva` refleja el modo del aplicativo según la documentación de Wompi. **No lo uses como única señal** para detectar el modo desarrollo: su valor no se ha verificado de forma independiente y el flag `esReal` de las respuestas del API llegó `true` con el negocio en desarrollo (verificado 2026-09-27). Usa `estaProductivo` de `business.get()`.
- `EnlacePago` viene `null` si el pago no se originó en un enlace de pago.
- `Monto` viene en **USD** (dólares, no centavos): un pago de `$2.50` llega como `2.5` (verificado con un webhook real el 2026-09-27). No lo dividas entre 100.

---

## ¿Por qué validar la firma?

Cualquier atacante podría enviar una petición HTTP POST a tu endpoint simulando un pago falso si no verificas la autenticidad del remitente.

`@wompikit/webhooks` protege tu sistema con:

1. **Firma HMAC-SHA256**: Wompi incluye el encabezado `wompi_hash` con el HMAC-SHA256 (hexadecimal) del **body crudo**, usando el **API Secret** de tu aplicativo como llave. El SDK lo verifica con `crypto.timingSafeEqual` para neutralizar ataques de temporización.
2. **Ventana de tolerancia**: `verifyWebhookSignature` rechaza payloads cuyo `FechaTransaccion` esté fuera de la ventana de `tolerance` segundos (300 por defecto), como defensa contra repetición de webhooks antiguos. Es una política **de WompiKit**, no un requisito de Wompi, y se mide contra `FechaTransaccion` (cuándo ocurrió el cobro), no contra la hora de entrega: si recibes notificaciones retrasadas o reintentadas (por ejemplo, 3DS que tardan), amplía `tolerance` o pásale `0` para desactivarla.

:::danger
Lee el body **crudo** (sin parsear) antes de verificar. Cualquier reserialización cambia el hash.
:::

---

## Implementación en Next.js (App Router)

```typescript
// app/api/webhooks/route.ts
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("wompi_hash") || "";

  try {
    // 1. Valida criptográficamente el cuerpo crudo (raw body)
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
      tolerance: 300,
    });

    // 2. Parsea el evento a un discriminated union fuertemente tipado
    const event = parseWebhook(payload);

    switch (event.type) {
      case "transaction.approved": {
        console.log(`✓ Pago ${event.data.IdTransaccion} aprobado por $${event.data.Monto}`);
        if (!event.data.EsProductiva) {
          console.log("Transacción de prueba: no se cobró al cliente");
        }
        // Guarda en tu base de datos y entrega la orden
        break;
      }

      default: {
        console.warn("Evento no esperado:", event.type);
      }
    }

    // 3. Responde 200 rápido: no ejecutes trabajo pesado antes de responder
    return Response.json({ received: true });
  } catch (error) {
    console.error("Fallo de seguridad en webhook:", error);
    return Response.json({ error: "Firma inválida o timestamp expirado" }, { status: 400 });
  }
}
```

:::note
`parseWebhook` puede clasificar un cargo de enlace recurrente como `recurring.subscription_charged` (según `ModuloUtilizado`), y contempla `transaction.declined` / `transaction.pending` por robustez. Wompi no emite esos valores en la práctica: sus webhooks corresponden a transacciones exitosas.
:::

La variable `WOMPI_WEBHOOK_SECRET` debe contener el **API Secret** de tu aplicativo de Wompi (el mismo `clientSecret`), que es la llave con la que Wompi calcula el HMAC.

---

## Implementación en Express

```typescript
import express from "express";
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

const app = express();

// IMPORTANTE: se requiere el raw body como Buffer o string sin parsear
app.post("/api/webhooks", express.raw({ type: "application/json" }), (req, res) => {
  const rawBody = req.body.toString("utf8");
  const signature = req.headers["wompi_hash"] as string;

  try {
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
    });

    const event = parseWebhook(payload);
    console.log("Pago aprobado:", event.data.IdTransaccion);

    res.status(200).json({ received: true });
  } catch (err) {
    res.status(400).json({ error: "Firma inválida" });
  }
});
```

---

## Handlers por Evento

También puedes registrar handlers tipados con `createWebhookHandler`:

```typescript
import { createWebhookHandler } from "@wompikit/webhooks";

const handler = createWebhookHandler({
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
  tolerance: 300,
});

handler.on("transaction.approved", (event) => {
  console.log("Pago aprobado:", event.data.IdTransaccion, event.data.Monto);
  // Encola el trabajo pesado y responde 200 cuanto antes
});

// En tu endpoint HTTP:
const event = await handler.handle(rawBody, signature);
```

---

## Reintentos y Confirmación

- Wompi indica que existen reintentos de entrega, pero **no publica una política** (número de intentos ni intervalos).
- Responde `200` lo antes posible y procesa el evento de forma asíncrona si tu lógica es pesada.
- El webhook no es la única fuente de verdad: si algo no cuadra, consulta la transacción con `GET /TransaccionCompra/{id}` (ver [Transacciones](/es/guides/transactions#consultar-una-transacción-por-id)).

---

## Validar los Parámetros de la URL de Redirect

Además del webhook, Wompi agrega parámetros de resultado a la URL de redirect (`urlRedirect`). Los parámetros y el orden de concatenación para el hash **dependen del origen del pago**:

| Origen                         | Parámetros en la URL                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| API (`/TransaccionCompra/3Ds`) | `idTransaccion`, `monto`, `esReal`, `formaPago`, `esAprobada`, `codigoAutorizacion`, `mensaje`, `hash` |
| Enlace de pago (`/EnlacePago`) | `identificadorEnlaceComercio`, `idTransaccion`, `idEnlace`, `monto`, `hash`                            |

El `hash` es el HMAC-SHA256 (hexadecimal) de la concatenación de los parámetros **en este orden exacto**, usando el API Secret como llave:

1. **API**: `idTransaccion + monto + esReal + formaPago + esAprobada + codigoAutorizacion + mensaje`
2. **Enlace de pago**: `identificadorEnlaceComercio + idTransaccion + idEnlace + monto`

El SDK lo verifica por ti con `verifyRedirectHash()` (o `assertRedirectHash()` si prefieres que lance):

```typescript
import { assertRedirectHash, verifyRedirectHash } from "@wompikit/webhooks";

// En el handler del servidor que recibe el redirect:
const resultado = verifyRedirectHash({
  url: request.url, // o request.nextUrl.searchParams.toString()
  secret: process.env.WOMPI_CLIENT_SECRET!,
  // variant: "api" | "payment_link"  ← se autodetecta si lo omites
});

if (!resultado.valid) {
  // resultado.reason explica el fallo; resultado.expectedHash vs receivedHash
  return new Response("Firma inválida", { status: 400 });
}

const { idTransaccion, monto, esAprobada } = resultado.params;

// …o con excepción tipada (WebhookError con código REDIRECT_INVALID_HASH):
const params = assertRedirectHash({ url: request.url, secret: process.env.WOMPI_CLIENT_SECRET! });
```

La variante se autodetecta: si la URL trae `identificadorEnlaceComercio` o `idEnlace` se usa el orden del enlace de pago, y en caso contrario el del API. La comparación es timing-safe e ignora mayúsculas/minúsculas, y los parámetros ausentes se omiten de la concatenación (igual que en el ejemplo oficial en C#).

:::danger
Si decides confiar solo en los parámetros de la URL de redirect, validar el `hash` es **indispensable**: sin él, un usuario podría cambiar `esAprobada=false` por `esAprobada=true` y generar un falso positivo. Además, verifica que `esAprobada` sea `true` y que el `monto` coincida antes de entregar la orden. **No uses `esReal` para distinguir una transacción de prueba**: llegó `true` en modo desarrollo; consulta `estaProductivo` del aplicativo.
:::

---

## Simulación y Pruebas Locales con la CLI

```bash
# Simular un webhook firmado localmente (lee WOMPI_WEBHOOK_SECRET de .env)
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks

# Iniciar un listener local para inspeccionar payloads en vivo
pnpm exec wompikit listen --port 4242
```

En un clon del monorepo sin proyecto generado, sustituye `pnpm exec wompikit` por `node packages/cli/dist/index.js`. El secreto se toma de `--secret`, de `WOMPI_WEBHOOK_SECRET` o del `.env` del directorio actual. Consulta [CLI y create-wompikit](/es/guides/cli).

:::note
Con `--secret` (o la variable `WOMPI_WEBHOOK_SECRET`) el listener **rechaza con HTTP 400** cualquier POST que no incluya el encabezado `wompi_hash`. Sin secret configurado corre en modo desarrollo: acepta el payload sin verificar la firma y muestra una advertencia.
:::
