---

title: Registro de Cambios (Changelog)
description: Historial de versiones y mejoras en WompiKit.
---

Todas las actualizaciones notables de este proyecto se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/) y [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-09-16

### Añadido

- **`@wompikit/types`**: Tipado exhaustivo para el OpenAPI público de Wompi SV (48 llamadas HTTP al API, 50 métodos públicos del SDK).
- **`@wompikit/core`**: Cliente HTTP robusto con OAuth2 Single-Flight Mutex, reintentos exponenciales automáticos y cabecera `Idempotency-Key` del lado del cliente (Wompi no implementa idempotencia del lado del servidor).
- **`@wompikit/webhooks`**: Validador criptográfico seguro con `timingSafeEqual`, tolerancia de 300s contra ataques de repetición y parser de eventos.
- **`@wompikit/cli`**: Herramienta de línea de comandos con diagnósticos (`doctor`), escucha de webhooks locales (`listen`) y simulación de eventos (`test webhook`).
- **`create-wompikit`**: CLI interactiva para crear proyectos con plantillas Next.js, Express y scripts de Node.js.
- **`apps/docs`**: Documentación bilingüe con Astro Starlight.
