---

title: Inicio Rápido
description: Crea tu primer enlace de pago y recibe la notificación del cobro con WompiKit.
---

En esta guía crearemos un enlace de pago en Wompi El Salvador y recibiremos la notificación del pago mediante webhooks.

:::note
Los paquetes aún no están publicados en npm. Para ejecutar esta guía desde el repositorio, sigue primero [Instalación](/es/getting-started/installation) y crea un proyecto con `create-wompikit --local` (consulta [CLI y create-wompikit](/es/guides/cli)).
:::

## 1. Inicializar el cliente Wompi

Importa `WompiClient` desde `@wompikit/core`:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv", // Opcional, "sv" por defecto
});
```

El cliente gestiona internamente la autenticación OAuth2, la caché de tokens con Single-Flight Mutex y los reintentos automáticos.

---

## 2. Crear un Enlace de Pago

Para cobrar a un cliente, genera un enlace de pago:

```typescript
async function crearCobro() {
  const enlace = await wompi.paymentLinks.create({
    nombreProducto: "Suscripción Premium WompiKit",
    monto: 25.5, // USD (el API trabaja en dólares, no en centavos)
    identificadorEnlaceComercio: "ORD-2026-0001",
    infoProducto: { descripcionProducto: "Acceso ilimitado por 1 mes" },
    configuracion: { urlRedirect: "https://mitienda.com/checkout/exito" },
  });

  console.log("URL para enviar al cliente:", enlace.urlEnlace);
  return enlace;
}
```

Envía la URL generada (`enlace.urlEnlace`) a tu cliente por WhatsApp, correo o redirígelo desde tu checkout web.

---

## 3. Recibir la Notificación del Pago (Webhook)

Cuando tu cliente completa el pago, Wompi envía una notificación HTTP POST con una firma criptográfica en el encabezado `wompi_hash`.

### En Next.js (App Router: `app/api/webhooks/route.ts`)

```typescript
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("wompi_hash") || "";

  try {
    // 1. Valida criptográficamente la autenticidad y evita repeticiones
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature,
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
      tolerance: 300,
    });

    // 2. Parsea a un evento discriminado fuertemente tipado
    const event = parseWebhook(payload);

    if (event.type === "transaction.approved") {
      console.log("Pago aprobado por $", event.data.Monto, "ID:", event.data.IdTransaccion);
      // Activa el producto en tu base de datos
    }

    return Response.json({ received: true });
  } catch (error) {
    return Response.json({ error: "Firma inválida o expirada" }, { status: 400 });
  }
}
```

:::caution
Wompi **solo envía webhooks de transacciones exitosas**: no recibirás notificaciones de pagos declinados, pendientes, reembolsos ni disputas. Consulta [Limitaciones de la API de Wompi SV](/es/guides/limitations#7-webhooks-solo-transacciones-exitosas).
:::

---

## 4. Probar en Desarrollo

Wompi no tiene un _sandbox_: el modo de prueba se activa por negocio en el panel de Wompi. Para saber si el negocio está en desarrollo usa `estaProductivo` de `business.get()` (`false` = modo desarrollo); **no** te fíes de `esReal`, que llegó `true` incluso en modo desarrollo (verificado contra el API real). Para simular un rechazo, envía el CVV `111` en un pago normal (no aplica a 3DS ni al cobro tokenizado).

Para probar tu endpoint de webhooks localmente, usa la CLI de WompiKit:

```bash
# En un proyecto generado con create-wompikit: lee WOMPI_WEBHOOK_SECRET de .env
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks

# Desde un clon del monorepo
node packages/cli/dist/index.js test webhook \
  --target http://localhost:3000/api/webhooks \
  --secret tu_webhook_secret
```

El comando firma el evento con el secreto indicado; si no hay `--secret` ni `WOMPI_WEBHOOK_SECRET` en el entorno o en `.env`, falla con un mensaje claro.

¡Listo! Tu integración de cobros con Wompi está funcionando y protegida contra suplantación. Revisa [Limitaciones de la API de Wompi SV](/es/guides/limitations) antes de diseñar funcionalidades como reembolsos o suscripciones.
