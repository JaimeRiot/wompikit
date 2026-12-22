---
"@wompikit/core": patch
"@wompikit/webhooks": patch
---

Correcciones de ciclo de vida HTTP en `@wompikit/core` y de validación de forma del payload en `@wompikit/webhooks`.

### @wompikit/core

- **Una señal ya abortada rechaza la petición sin enviarla.** `HttpClient.request()` comprueba `signal.aborted` antes de pedir el token y de invocar `fetch`; lanza `WompiError` (`WOMPIKIT_NETWORK_ERROR`, mensaje `Request aborted by the caller: …`) y conserva `signal.reason` como causa.
- **El listener de `abort` se retira siempre.** Cada intento elimina el listener que registra sobre la señal externa en un `finally` que cubre éxito, error, timeout, reintento y refresco de token. Reutilizar una misma señal entre peticiones ya no acumula listeners ni dispara `MaxListenersExceededWarning`.
- **`timeoutMs` cubre también la lectura del cuerpo.** El temporizador se limpia al terminar de leer la respuesta (cuerpo correcto o cuerpo de error), no al recibir las cabeceras, y aborta el stream pendiente al vencer el plazo. Un `GET` que vence durante la lectura se reintenta según `RetryConfig`; las escrituras no se reintentan y un aborto del llamador nunca se reintenta.

### @wompikit/webhooks

- **`verifyWebhookSignature()` rechaza payloads JSON que no son objetos.** `null`, arrays y primitivas con firma válida lanzan `WebhookError` con código `WEBHOOK_MALFORMED` en lugar de devolverse como `WompiWebhookPayload` o provocar un `TypeError`; `createWebhookHandler()` notifica así un `WebhookError` real en `onError`.
- Los SDK de PHP (`WebhookVerifier::verify()`) y Python (`verify_webhook()`) aplican la misma validación para mantener la paridad de comportamiento.
