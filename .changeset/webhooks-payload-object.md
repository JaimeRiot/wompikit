---
"@wompikit/webhooks": patch
---

Validación de forma del payload JSON en `verifyWebhookSignature()` (#25).

- **`verifyWebhookSignature()` rechaza payloads JSON que no son objetos.** `null`, arrays y primitivas con firma válida lanzan `WebhookError` con código `WEBHOOK_MALFORMED` en lugar de devolverse como `WompiWebhookPayload` o provocar un `TypeError`; `createWebhookHandler()` notifica así un `WebhookError` real en `onError`.
- Los SDK de PHP (`WebhookVerifier::verify()`) y Python (`verify_webhook()`) aplican la misma validación para mantener la paridad de comportamiento.
