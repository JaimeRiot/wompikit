# Registro de implementación — Integration Lab SV (Etapa A)

**Fecha:** 22 de diciembre de 2026
**Alcance:** Etapa A de la especificación «Integration Lab SV» v0.2 (LAB-000, A1–A4, S01–S07, AT-01..AT-12 y puertas de seguridad).
**Estado:** Backend funcional y pruebas completadas. La modernización UI/UX de las superficies visuales y el editor de apariencia (secciones 15–28) **no se ha iniciado** y queda para una etapa posterior, según el orden estricto de ejecución.

## 1. Línea base antes de modificar el repositorio

Repositorio `wompikit`, rama `main`, commit `4273950` (árbol limpio).

| Comando                  | Resultado                       |
| ------------------------ | ------------------------------- |
| `pnpm lint`              | OK (Biome 2.6.11, 354 archivos) |
| `pnpm typecheck`         | OK (23/23 tareas)               |
| `pnpm test`              | OK (20/20 tareas)               |
| `docker --version`       | 29.7.2                          |
| `docker compose version` | v5.3.1                          |

Ningún archivo de los paquetes, aplicaciones o SDK existentes se modificó para incorporar el laboratorio. Se añadieron únicamente el paquete privado `@wompikit/integration-lab`, las entradas de documentación, ejemplos, empaquetado Docker y la actualización de `pnpm-lock.yaml` y del `README.md` raíz.

## 2. Auditoría LAB-000 (inventario real)

Superficies inspeccionadas sin cambios en su comportamiento:

- `apps/playground/src/app`: `page.tsx`, `layout.tsx`, `globals.css`, `api/dev-mode/route.ts`, `api/payment-link/route.ts`, `api/webhooks/route.ts`, `mock/payment-link/[id]/page.tsx`, `mock/three-ds/page.tsx`.
- `apps/playground/src/components`: `CheckoutTab.tsx`, `DevModeBadge.tsx`, `PaymentLinksTab.tsx`, `ThreeDsTab.tsx`, `TokenizationTab.tsx`, `WebhooksTab.tsx`, `icons.tsx`; cliente simulado en `lib/mock-client.ts`.
- `apps/cloud/src/app`: `page.tsx`, `links`, `transactions`, `cards`, `credentials`, `subscriptions`, `reconciliation`, `layout.tsx`, `globals.css`; componentes `CloudShell`, `DemoBanner`, `Header`, `Sidebar`, `icons` y `context/CloudContext.tsx`.
- `apps/docs`: configuración Starlight bilingüe (`astro.config.mjs`), `src/styles/custom.css` y guías ES/EN.
- `packages/react/src`: `WompiCardForm`, `WompiProvider`, `WompiQuickPayButton`, `WompiRedirectHandler`, `WompiStatus`, `WompiThreeDsChallenge`, hooks, context, utilidades y `styles/wompi-theme.css`.
- `packages/checkout/src`: `WompiCheckout`, `CheckoutModal`, `CheckoutProgress`, `CheckoutSummary`, `CartItemList`, `CouponInput`, `CustomerForm`, `ShippingSelector`, context y `styles/checkout.css`.
- `packages/core/src`, `packages/types/src`, `packages/webhooks/src`, `packages/cli/src`: contratos y cliente HTTP sin cambios.

Este inventario es la base para la etapa de modernización visual; no se crearon pantallas ni rutas ficticias.

## 3. ADR-001 — Decisión del motor de emulación

| Criterio                                   | WireMock                      | Prism (OpenAPI mock) | Motor propio Hono + Node (elegido)                                 |
| ------------------------------------------ | ----------------------------- | -------------------- | ------------------------------------------------------------------ |
| Estado persistente y máquina de estados    | Configuración externa, frágil | Stateless por diseño | Estado en proceso + transiciones legales                           |
| OAuth2 separado de REST                    | Posible con dos instancias    | Limitado             | Dos listeners dedicados, compatible con `apiBaseUrl`/`authBaseUrl` |
| IDs y reloj deterministas                  | No nativo                     | No nativo            | PRNG con semilla y reloj virtual                                   |
| Escenarios timeout antes/después de commit | Simulable con demoras         | No                   | Middleware dedicado (commit + retardo)                             |
| Webhooks firmados y control SSRF           | Requiere scripting externo    | No cubierto          | HMAC-SHA256, allowlist, `redirect: manual`                         |
| Arranque reproducible (`pnpm`/Docker/CLI)  | Dependencia externa           | Dependencia externa  | Sin servicios externos, un solo paquete del monorepo               |

**Decisión:** motor propio sobre Hono 5 + `@hono/node-server`, zod 4 y `node:crypto`, con `better-sqlite3` opcional para instantáneas. Motivo: los requisitos P0 exigen estado, determinismo, semántica de timeout y seguridad de entregas que un mock stateless no puede garantizar sin capas adicionales. No se introduce ninguna dependencia de LocalStack ni de Wompi.

## 4. Estructura del módulo

```text
packages/integration-lab/
├── src/
│   ├── contracts.ts     versión de contrato, fidelidad y catálogo de escenarios
│   ├── rng.ts           PRNG determinista (mulberry32) con estado reanudable
│   ├── clock.ts         reloj virtual
│   ├── money.ts         centavos enteros ↔ USD (2 decimales)
│   ├── redact.ts        redacción de claves sensibles y referencias circulares
│   ├── state.ts         tipos de estado y snapshot serializable
│   ├── persistence.ts   instantánea SQLite opcional (better-sqlite3)
│   ├── emulator.ts      listeners REST/OAuth, rutas de negocio, admin y webhooks
│   ├── testkit.ts       startTestLab, waitForWebhooks, verifyLabWebhook
│   ├── cli.ts           bin wompikit-lab
│   ├── index.ts         exportaciones públicas
│   ├── unit.test.ts     dinero, RNG, redacción, metadatos
│   └── emulator.test.ts 30 pruebas de aceptación, escenarios y seguridad
├── examples/            vitest, node-http, wompikit, python, github-actions
├── fixtures/            6 payloads sintéticos sin datos personales
├── Dockerfile, docker-compose.yml, README.md, vitest.config.ts
```

## 5. Contratos y fidelidad

Versión `1.0.0`, fecha de verificación `2026-12-22`, proveedor `wompi-sv`. `LAB_ENDPOINTS` etiqueta cada ruta como `verified`, `spec-based`, `approximate` o `synthetic`. No se etiqueta como `verified` ningún endpoint sin comprobación en vivo.

- Mensajes serializados en USD, almacenamiento interno en centavos enteros (mínimo 0.01 USD, máximo 1.000.000.000,00 USD, máximo 2 decimales).
- Máquina de estados: `created → pending → approved | declined | expired`. Los estados terminales no tienen transiciones salientes; `InvalidTransitionError` → 409 y `LabNotFoundError` → 404.
- El checkout simulado exhibe «SIMULACIÓN — NO ES UN PAGO REAL», escapa toda entrada del usuario y no solicita datos de tarjeta.
- Todas las respuestas llevan `x-lab-simulation: true` y `x-lab-contract-version`; las entregas sintéticas además llevan `x-lab-synthetic-event: true`.

## 6. Cobertura de pruebas y puertas

**38 pruebas activas** (7 unitarias + 30 de emulador + 1 ejemplo de Vitest), todas en verde.

| Requisito | Prueba                                                                                   |
| --------- | ---------------------------------------------------------------------------------------- |
| AT-01     | funciona completamente sin red (`WompiClient` apuntando a los listeners locales)         |
| AT-02     | acepta credenciales de demostración y rechaza otras                                      |
| AT-03     | crea y consulta enlace de pago por 2.50 USD                                              |
| AT-04     | enlace → checkout simulado → webhook firmado → consulta de transacción                   |
| AT-05     | `duplicate_webhook` entrega dos veces y la deduplicación conserva un solo pago           |
| AT-06     | `timeout_after_commit` conserva la transacción pese al timeout del cliente               |
| AT-07     | `auth_401` produce el error esperado en el SDK (`WOMPIKIT_AUTH_FAILED`)                  |
| AT-08     | `invalid_signature` produce un webhook rechazado por `@wompikit/webhooks`                |
| AT-09     | mismo flujo AT-03 con importe USD y `estaProductivo: false`                              |
| AT-10     | misma semilla y `reset` reproducen IDs y sellos de tiempo                                |
| AT-11     | transacciones rechazadas no emiten webhook automático; la entrega sintética es explícita |
| AT-12     | credenciales de aspecto real se rechazan y nunca se reenvían                             |

Puertas de seguridad adicionales: rechazo de enlace no loopback sin `adminToken`, token de administración en `/_lab/*` (excepto health y checkout), redacción de tarjeta/CVV/secretos/tokens en `/_lab/requests`, allowlist de destinos de webhook (SSRF) con `attempts: 0` para destinos bloqueados, y validación de transiciones 409/404.

## 7. Pendiente y riesgos conocidos

- **Etapa de UI/UX (secciones 15–28):** no iniciada por mandato del orden de ejecución. Incluye inventario y modernización de `apps/playground`, `apps/cloud`, `apps/docs`, `packages/react`, `packages/checkout`, la interfaz del Lab y el editor de apariencia, con criterios visuales, viewport, estados, accesibilidad y pruebas verificables.
- **P1 fuera de alcance de la Etapa A:** flujo 3DS ficticio, política de reintentos configurable, detección de deriva OpenAPI, panel web de inspección y exportación de trazas.
- **SQLite:** dependencia opcional nativa (`better-sqlite3`). El modo memoria funciona sin ella.
- **Docker:** el destino de webhooks dentro del contenedor requiere allowlist si apunta a un host distinto de loopback; la Compose solo publica en `127.0.0.1` y exige token de administración por el enlace `0.0.0.0` interno.
