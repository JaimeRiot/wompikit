---
"@wompikit/core": patch
---

Correcciones de ciclo de vida HTTP en `HttpClient` (#22, #23, #24).

- **Una señal ya abortada rechaza la petición sin enviarla.** `HttpClient.request()` comprueba `signal.aborted` antes de pedir el token, de nuevo al obtenerlo y antes de invocar `fetch`; lanza `WompiError` (`WOMPIKIT_NETWORK_ERROR`, mensaje `Request aborted by the caller: …`) y conserva `signal.reason` como causa. Un aborto durante la espera del token OAuth2 tampoco llega a enviar la petición.
- **El listener de `abort` se retira siempre.** Cada intento elimina el listener que registra sobre la señal externa en un `finally` que cubre éxito, error, timeout, reintento y refresco de token. Reutilizar una misma señal entre peticiones ya no acumula listeners ni dispara `MaxListenersExceededWarning`.
- **`timeoutMs` cubre también la lectura del cuerpo.** El temporizador se limpia al terminar de leer la respuesta (cuerpo correcto o cuerpo de error), no al recibir las cabeceras, y aborta el stream pendiente al vencer el plazo. Un `GET` que vence durante la lectura se reintenta según `RetryConfig`; las escrituras no se reintentan y un aborto del llamador nunca se reintenta.
