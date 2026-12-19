---

title: Conceptos Clave
description: Principios de arquitectura, manejo monetario y ciclo de vida de transacciones en WompiKit.
---

Comprender estos conceptos te ayudará a construir integraciones sólidas y a prueba de fallos con Wompi El Salvador.

## 1. Manejo Monetario: Enteros vs. Decimales

JavaScript utiliza números de punto flotante de doble precisión (IEEE 754), lo que puede causar errores de redondeo como `0.1 + 0.2 === 0.30000000000000004`.

En WompiKit estandarizamos el manejo de dinero con funciones utilitarias en `@wompikit/core`:

```typescript
import { toCents, toDecimal } from "@wompikit/core";

// Convierte dólares a centavos enteros para guardar o enviar
const centavos = toCents(19.99); // 1999

// Convierte centavos a formato decimal seguro para presentar al usuario
const dolares = toDecimal(1999); // 19.99
```

:::caution
Guarda siempre los montos de tus compras y saldos en centavos enteros (`integer` o `bigint`) en tu base de datos (PostgreSQL, MySQL, SQLite, MongoDB). Recuerda que el API de Wompi recibe montos en dólares (`decimal`): convierte con `toDecimal` justo antes de enviar.
:::

---

## 2. Reintentos y Correlación de Escrituras

En transacciones financieras distribuidas, una caída de red entre tu servidor y Wompi puede dejar en duda si el cobro se ejecutó o no.

`@wompikit/core` reintenta de forma transparente ante errores de red y respuestas `429`/`5xx`, con retroceso exponencial (_exponential backoff_ con fluctuación) y un máximo de 3 intentos:

- Intento 1: ~500 ms
- Intento 2: ~1,000 ms
- Intento 3: ~2,000 ms

:::danger
**Wompi no implementa idempotencia del lado del servidor.** El SDK añade un encabezado `Idempotency-Key` a las operaciones mutantes (`POST`, `PUT`, `DELETE`), pero el API lo ignora: un reintento puede crear una segunda transacción. Usa `idExterno` para correlacionar tu orden y confirma el resultado consultando la transacción o esperando el webhook. Ver [Limitaciones de la API de Wompi SV](/es/guides/limitations#4-sin-idempotencia-del-lado-del-servidor).
:::

---

## 3. Concurrencia de Tokens: Single-Flight Mutex

La API de Wompi requiere un token OAuth2 Bearer que expira periódicamente. Si tu aplicación recibe 100 pagos simultáneos en el momento en que el token expira, una implementación tradicional enviaría 100 solicitudes simultáneas al endpoint de autenticación, provocando bloqueos por límite de tasa (`HTTP 429 Too Many Requests`).

WompiKit implementa un **Single-Flight Promise Mutex**:

1. La primera llamada que detecta la expiración dispara la promesa de autenticación.
2. Las otras 99 llamadas concurrentes esperan la misma promesa en memoria.
3. Al resolverse, todas las solicitudes proceden con el nuevo token sin generar tráfico redundante.

---

## 4. Ciclo de Vida de una Transacción

```
Cliente inicia pago
        │
        ▼
[Solicitud de Transacción]
        │
        ├── ¿Requiere 3D Secure (3DS)?
        │         │
        │         ├─ Sí ──► Redirección a urlCompletarPago3Ds
        │         └─ No ──► Procesamiento inmediato
        │
        ▼
[Respuesta de Wompi]
        │
        ├── ExitosaAprobada  ──► Webhook a tu servidor
        ├── ExitosaDeclinada ──► El banco emisor rechazó el cobro
        ├── Fallida          ──► Error técnico; reintentar con idExterno
        └── Pendiente        ──► Consultar de nuevo o esperar el webhook
```

Recuerda que los webhooks **solo notifican transacciones exitosas**: para los demás resultados debes consultar la transacción con `wompi.transactions.getById(idTransaccion)`.

---

## 5. Principio P7: Integridad y Psicología Ética

WompiKit promueve interfaces de pago claras y transparentes. Rechazamos patrones oscuros (_dark patterns_):

- No usamos temporizadores falsos de cuenta regresiva.
- No ocultamos comisiones ni costos adicionales.
- Brindamos retroalimentación inmediata sobre el estado real de la transacción.
