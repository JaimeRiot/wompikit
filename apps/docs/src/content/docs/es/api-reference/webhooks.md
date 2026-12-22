---

title: "@wompikit/webhooks"
description: Referencia de las funciones de verificación criptográfica y el parser de eventos de webhook.
---

`@wompikit/webhooks` es un módulo ligero, pensado para entornos edge (Cloudflare Workers, Vercel Edge) o servidores Node.js tradicionales.

## Funciones Criptográficas

### `verifyWebhookSignature(input: VerifyWebhookSignatureInput): WompiWebhookPayload`

Calcula el HMAC-SHA256 (hexadecimal) del body crudo con el API Secret y lo compara en tiempo constante con la firma recibida (`crypto.timingSafeEqual`).

```typescript
export interface VerifyWebhookSignatureInput {
  payload: string; // Body crudo, sin parsear
  signature: string; // Valor del header "wompi_hash"
  secret: string; // API Secret del aplicativo
  tolerance?: number; // Ventana anti-repetición en segundos (por defecto: 300; 0 la desactiva)
}
```

- Lanza `WebhookError` con código `WEBHOOK_INVALID_SIGNATURE`, `WEBHOOK_EXPIRED` o `WEBHOOK_MALFORMED`.
- Retorna el objeto `WompiWebhookPayload` ya parseado y validado.
- El payload debe ser un objeto JSON: un `null`, un array o una primitiva con firma válida se rechazan con `WEBHOOK_MALFORMED`.

---

### `generateWebhookSignature(payload: string, secret: string): string`

Genera la firma HMAC-SHA256 hexadecimal de un payload. Útil para pruebas unitarias y simulaciones locales.

```typescript
const firma = generateWebhookSignature(rawBody, process.env.WOMPI_WEBHOOK_SECRET!);
```

---

## Parser de Eventos

### `parseWebhook(payload: WompiWebhookPayload): ParsedWebhookEvent`

Convierte el payload verificado en una unión discriminada según `ModuloUtilizado` y `ResultadoTransaccion`. Los tipos que puede emitir son:

- `transaction.approved`
- `transaction.declined`
- `transaction.pending`
- `recurring.subscription_charged`
- `recurring.subscription_failed`

:::caution
Wompi **solo envía webhooks de transacciones exitosas**, por lo que en la práctica el parser emite `transaction.approved` (o `recurring.subscription_charged` para cargos de enlaces recurrentes). Los demás tipos existen como defensa ante valores inesperados. No hay eventos de reembolsos, disputas ni ciclo de vida de suscripciones: ver [Limitaciones de la API de Wompi SV](/es/guides/limitations#7-webhooks-solo-transacciones-exitosas).
:::

---

## Handlers por Evento

### `createWebhookHandler(config): WebhookHandler`

```typescript
export interface WebhookHandlerConfig {
  secret: string;
  tolerance?: number;
  onError?: (err: WebhookError) => void;
}
```

```typescript
import { createWebhookHandler } from "@wompikit/webhooks";

const handler = createWebhookHandler({
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
  tolerance: 300,
  onError: (err) => console.error("Webhook rechazado:", err.code),
});

handler.on("transaction.approved", (event) => {
  console.log("Pago aprobado:", event.data.IdTransaccion, event.data.Monto);
});

// En tu endpoint HTTP:
const event = await handler.handle(rawBody, signature);
```

`handle` verifica la firma, parsea el evento, ejecuta los handlers registrados y devuelve el evento. Si la verificación falla, lanza `WebhookError`.

---

## Validador Booleano

### `new WebhookValidator({ secret, tolerance }).verify(payload, signature): boolean`

Variante que devuelve `true`/`false` en lugar de lanzar una excepción. Útil en middleware:

```typescript
import { WebhookValidator } from "@wompikit/webhooks";

const validator = new WebhookValidator({ secret: process.env.WOMPI_WEBHOOK_SECRET! });

if (!validator.verify(rawBody, signature)) {
  return new Response("Firma inválida", { status: 400 });
}
```

---

## Validación del Hash del Redirect

### `verifyRedirectHash(input): RedirectVerificationResult`

Verifica el parámetro `hash` que Wompi agrega a la URL de redirect, sin lanzar excepción: devuelve `{ valid, variant, params, signedPayload, expectedHash, receivedHash, reason? }`.

```typescript
export interface VerifyRedirectHashInput {
  url?: string | URL; // URL completa (o solo el query string)
  params?: RedirectParams; // Alternativa si ya los extrajiste
  secret: string; // API Secret del aplicativo
  variant?: "api" | "payment_link"; // Se autodetecta si se omite
}
```

- La variante `api` firma `idTransaccion + monto + esReal + formaPago + esAprobada + codigoAutorizacion + mensaje`; la variante `payment_link` firma `identificadorEnlaceComercio + idTransaccion + idEnlace + monto`. Los parámetros ausentes se omiten.
- `assertRedirectHash(input)` hace lo mismo pero lanza `WebhookError` (`REDIRECT_INVALID_HASH`) si el hash no es válido, y devuelve `RedirectParams`.
- `computeRedirectHash(params, secret, variant?)`, `extractRedirectParams(url)`, `detectRedirectVariant(params)` y `buildRedirectHashPayload(params, variant)` están disponibles por separado.
- **Debe ejecutarse en el servidor**: la llave es el API Secret y nunca debe llegar al navegador.
- La comparación es timing-safe e ignora mayúsculas/minúsculas en el hex.

---

## Códigos de Error

| Código                      | Significado                                                                     |
| --------------------------- | ------------------------------------------------------------------------------- |
| `WEBHOOK_INVALID_SIGNATURE` | La firma no coincide o falta.                                                   |
| `WEBHOOK_EXPIRED`           | `FechaTransaccion` está fuera de la ventana de tolerancia.                      |
| `WEBHOOK_MALFORMED`         | El payload no es un string válido, no es JSON parseable o no es un objeto JSON. |
| `REDIRECT_INVALID_HASH`     | El `hash` de la URL de redirect no coincide con el calculado.                   |
| `REDIRECT_MALFORMED`        | No se pudo leer la URL de redirect (faltan `url`/`params` o el secreto).        |
