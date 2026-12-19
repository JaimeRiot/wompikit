# Arquitectura, puertos y modelo de despliegue

Este documento explica cómo se integran las piezas de WompiKit, qué puerto usa cada una y qué hace falta desplegar según el objetivo. La idea principal: **es un monorepo de piezas independientes, no una aplicación monolítica**. Comparten código fuente en tiempo de compilación, pero cada una se publica o despliega por separado.

## 1. Mapa mental

```text
Librerías que hablan con Wompi
  packages/types ──┐
  packages/core ───┼──► API de Wompi El Salvador (api.wompi.sv / id.wompi.sv)
  packages/webhooks┤
  packages/react ──┤        (cada consumidor usa sus propias credenciales)
  packages/checkout┤
  packages/billing ┤
  ...              ┘
  sdks/php, sdks/python (implementaciones independientes)

Aplicaciones del repositorio
  apps/docs        estático, sin backend          puerto 4321
  apps/cloud       demo Next.js, datos de ejemplo  puerto 3003
  apps/playground  Next.js con rutas /api/*        puerto 3001
  apps/api         servicio Hono + SQLite          puerto 4000
  packages/cli     herramienta local; listen :4242
```

No hay una base de datos compartida ni un proceso paraguas:

- `apps/docs` no habla con `apps/api`.
- `apps/cloud` no habla con `apps/api` ni con Wompi: es una demostración con datos de ejemplo.
- `apps/playground` es autocontenido: tiene sus propias rutas de servidor y, para tokenización, pago guiado y 3D Secure, usa un cliente simulado en el navegador.
- `apps/api` es el único backend multi-tenant del repositorio, pero todavía no está conectado a `apps/cloud`.
- Las librerías `packages/*` y los SDKs de `sdks/*` se integran en el proyecto de quien los consume, no dentro de estas apps.

## 2. Puertos

| Servicio                       | Puerto por defecto | Cómo se inicia                                 | Comentario                                                                                         |
| ------------------------------ | ------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Documentación (`apps/docs`)    | `4321`             | `pnpm --filter @wompikit/docs dev` o `preview` | Astro/Starlight; el build queda en `apps/docs/dist`                                                |
| Playground (`apps/playground`) | `3001`             | `pnpm --filter @wompikit/playground dev`       | Next.js; las rutas `/api/dev-mode`, `/api/payment-link` y `/api/webhooks` viven en el mismo puerto |
| Panel demo (`apps/cloud`)      | `3003`             | `pnpm --filter @wompikit/cloud dev`            | Next.js; sin variables de entorno ni backend                                                       |
| API (`apps/api`)               | `4000`             | `pnpm --filter @wompikit/api dev`              | Se cambia con `PORT`; expone `/health` y `/v1/*`                                                   |
| CLI `wompikit listen`          | `4242`             | `npx wompikit listen`                          | Escucha en `127.0.0.1`; para Wompi se expone con un túnel (por ejemplo ngrok)                      |
| API de Wompi                   | externo            | —                                              | `api.wompi.sv` e `id.wompi.sv`; no forma parte del despliegue                                      |

`pnpm dev` en la raíz usa Turborepo y levanta todas las tareas `dev` persistentes a la vez. Para trabajar en una sola pieza conviene usar `pnpm --filter <paquete> dev`. Ten en cuenta que `apps/api` se detiene si faltan sus tres secretos.

## 3. Cada pieza en detalle

### 3.1 Librerías npm (`packages/*`)

Son doce paquetes publicables:

- Núcleo de integración: `@wompikit/types`, `@wompikit/core`, `@wompikit/webhooks`, `@wompikit/cli`, `create-wompikit`.
- Interfaz y negocio: `@wompikit/react`, `@wompikit/checkout`, `@wompikit/billing`, `@wompikit/analytics`, `@wompikit/fraud-rules`, `@wompikit/dte`, `@wompikit/whatsapp`.

Se compilan con `tsup` a `dist/` y se publican en npm con Changesets (`pnpm changeset`, `pnpm version-packages`, `pnpm release`). No son servicios: no tienen puerto ni proceso propio. El consumidor las instala y las ejecuta en su aplicación.

Dependencia interna: `core`, `webhooks`, `react`, `checkout`, `billing`, etc. dependen de `types` y entre sí mediante `workspace:*`; Turborepo compila primero las dependencias (`dependsOn: ["^build"]`). Los paquetes del workspace se resuelven por `dist/`, así que después de tocar `packages/*/src` hay que compilar el paquete para que otras apps lo vean.

### 3.2 Documentación (`apps/docs`)

- Generador: Astro 5 con Starlight, contenido bilingüe en `src/content/docs/es` y `src/content/docs/en`.
- Salida: sitio completamente estático en `apps/docs/dist` (HTML, CSS, JS, Pagefind para búsqueda y `sitemap-index.xml`).
- No necesita Node en producción: se puede publicar en cualquier hosting estático o CDN.
- El dominio configurado es `https://wompikit.dev`.
- La tipografía Archivo se carga con `@import` de Google Fonts desde `src/styles/custom.css`; si el sitio debe funcionar sin red externa, hay que alojar la fuente localmente.

### 3.3 Playground (`apps/playground`)

Aplicación Next.js 14 con dos tipos de piezas:

- **Navegador**: pestañas de pago guiado, enlaces de pago, tokenización, notificaciones y 3D Secure.
  - Pago guiado, tokenización y 3D Secure usan `src/lib/mock-client.ts`: un cliente `WompiClient` con `tokenization.create` sustituido por una respuesta local. No llaman a Wompi y funcionan sin credenciales.
  - El flujo 3D Secure carga el desafío simulado desde `/mock/three-ds` en el mismo playground.
- **Servidor (rutas de Next.js)**:
  - `GET /api/dev-mode`: consulta `business.get()` si hay credenciales y reporta si el negocio está en producción o desarrollo; si no hay credenciales devuelve el estado simulado.
  - `POST /api/payment-link`: con credenciales configuradas llama a `client.paymentLinks.create()` en la API real de Wompi; sin credenciales devuelve un enlace simulado que apunta a `/mock/payment-link/[id]`.
  - `POST /api/webhooks`: valida firma HMAC-SHA256 y ventana de 300 segundos. El simulador del navegador firma con la clave de demostración y envía `x-playground-demo: 1`; las peticiones externas usan `WOMPI_WEBHOOK_SECRET`.

Variables de entorno (todas opcionales):

| Variable               | Uso                                                          |
| ---------------------- | ------------------------------------------------------------ |
| `WOMPI_CLIENT_ID`      | Credencial de Wompi para `dev-mode` y enlaces de pago reales |
| `WOMPI_CLIENT_SECRET`  | Secreto de Wompi; solo se usa en el servidor de Next.js      |
| `WOMPI_WEBHOOK_SECRET` | Secreto para validar webhooks externos                       |
| `NEXT_PUBLIC_DOCS_URL` | URL del enlace "Documentación" del encabezado                |

Despliegue: necesita un runtime Node porque tiene rutas de servidor. No requiere base de datos. Si se publica con credenciales, hay que protegerlas como cualquier secreto de servidor y no versionar `.env.local`.

### 3.4 Panel de demostración (`apps/cloud`)

- Next.js 14 con páginas para resumen, enlaces de pago, transacciones, tarjetas guardadas, suscripciones, conciliación, credenciales y planes.
- Todo el estado vive en el navegador: los datos son fixtures locales y las acciones simuladas muestran avisos.
- No hace `fetch`, no usa `apps/api` y no necesita variables de entorno.
- El build actual prerenderiza las páginas como estáticas. Se puede servir con `next start` o adaptar para exportación estática si se añade `output: "export"` en la configuración de Next.
- Es una vitrina de producto y una referencia visual; no procesa pagos ni almacena credenciales.

### 3.5 Backend (`apps/api`)

- Hono sobre Node (`@hono/node-server`), Drizzle ORM y SQLite (`better-sqlite3`).
- Rutas montadas: `/v1/auth`, `/v1/credentials`, `/v1/api-keys`, `/v1/payment-links`, `/v1/transactions`, `/v1/billing`, `/v1/analytics`, `/v1/webhooks`. Salud: `GET /health`.
- Guarda credenciales de Wompi cifradas con AES-256-GCM y usa un `tenant_id` para aislar datos.
- Variables obligatorias: `JWT_SECRET` (≥32 caracteres), `WOMPIKIT_ENCRYPTION_KEY` (32 bytes en hex de 64 o base64 de 44) y `PORTAL_SECRET` (≥32 caracteres). Sin ellas el proceso sale con error al iniciar.
- Variables opcionales: `PORT` (4000), `DATABASE_PATH` (por defecto `:memory:`), `CORS_ALLOWED_ORIGINS` (lista separada por comas; sin definir solo permite orígenes locales), `PORTAL_RETURN_URL_ALLOWLIST`, `TRUSTED_PROXY_HOPS` (0 por defecto).
- Con `DATABASE_PATH` en archivo, SQLite necesita un volumen persistente y una sola instancia escribiendo. Para escalar horizontalmente habría que migrar el almacenamiento.
- Operación: ejecutar detrás de TLS y un proxy inverso, definir `TRUSTED_PROXY_HOPS` solo si el proxy es el único acceso, respaldar el archivo SQLite y revisar a mano `migrations/0001_wompi_credentials_unique_tenant_region.sql` antes de aplicarlo en bases existentes.
- No está conectado a `apps/cloud`; si se conecta en el futuro, el origen del panel debe añadirse a `CORS_ALLOWED_ORIGINS` y el frontend debe autenticarse con JWT.

### 3.6 SDKs PHP y Python (`sdks/*`)

- Implementaciones independientes del SDK de TypeScript.
- `sdks/php`: `composer.json` con PSR-4, PHP ≥8.1 y PHPUnit.
- `sdks/python`: `pyproject.toml`, Python ≥3.9, sin dependencias externas (usa la biblioteca estándar).
- No son servicios: se distribuyen como paquetes de librería (Packagist/Composer y PyPI) y se integran en el backend del comercio.

### 3.7 CLI (`packages/cli`)

- Binario `wompikit` instalado por npm.
- Comandos principales: `init`, `doctor`, `listen`, `test webhook` y `replay`.
- `listen` levanta un receptor HTTP local en `127.0.0.1:4242` (configurable) para recibir webhooks de Wompi durante el desarrollo. Como escucha solo en localhost, para recibir eventos desde Wompi hay que exponerlo con un túnel.
- No se despliega en un servidor.

## 4. Flujos de integración

### 4.1 Un comercio que usa el SDK

```text
App del comercio (backend Node)
  └─ instala @wompikit/core, @wompikit/types, @wompikit/webhooks...
       └─ llama a api.wompi.sv con su Client ID y Client Secret
            └─ Wompi responde y, si configura webhooks, notifica al backend del comercio
```

- El frontend puede usar `@wompikit/react` o `@wompikit/checkout` para la interfaz, pero el Client Secret debe quedarse en el servidor.
- La tokenización (`POST /Tokenizacion`) y los cobros se hacen desde el backend; en el navegador se usan enlaces de pago o checkout alojado.
- El backend del comercio valida los webhooks con `@wompikit/webhooks` antes de confiar en ellos.

### 4.2 Playground

```text
Navegador ──► pestañas de demo
   ├─ pago guiado / tokenización / 3D Secure ──► mock local (sin red)
   ├─ enlaces de pago ──► POST /api/payment-link ──► Wompi API (solo si hay credenciales)
   ├─ notificaciones ──► POST /api/webhooks (valida firma localmente)
   └─ encabezado ──► GET /api/dev-mode ──► Wompi API (solo si hay credenciales)
```

### 4.3 Backend gestionado (`apps/api`)

```text
Cliente HTTP (panel o API) ──► apps/api /v1/* ──► SQLite (tenants, credenciales cifradas, billing...)
                                      │
                                      └─► Wompi API con las credenciales descifradas del tenant
```

El panel `apps/cloud` todavía no consume estas rutas; hoy es una demo visual independiente.

### 4.4 Documentación

```text
apps/docs/src/content/docs ──► astro build ──► apps/docs/dist (estático)
```

Sin llamadas a `apps/api` ni a Wompi.

## 5. Modelo de despliegue

**No hace falta desplegar todo el repositorio para tener algo útil.** Cada artefacto tiene su propio ciclo:

| Artefacto         | Resultado del build       | Destino típico                    | Runtime        | Estado persistente |
| ----------------- | ------------------------- | --------------------------------- | -------------- | ------------------ |
| `packages/*`      | `dist/`                   | npm (Changesets)                  | No aplica      | No                 |
| `apps/docs`       | `apps/docs/dist` estático | CDN / hosting estático            | No             | No                 |
| `apps/playground` | `.next/`                  | Hosting Node para Next.js         | Node           | No                 |
| `apps/cloud`      | `.next/`                  | Hosting Node o estático adaptado  | Node o ninguno | No                 |
| `apps/api`        | `dist/index.js`           | Servidor o contenedor con volumen | Node           | SQLite en volumen  |
| `sdks/php`        | Código fuente             | Packagist / Composer              | No aplica      | No                 |
| `sdks/python`     | Código fuente             | PyPI                              | No aplica      | No                 |

### Topologías posibles

1. **Solo librerías**: publicas `packages/*` en npm y los SDKs en sus registros. No despliegas ninguna app.
2. **Presencia pública mínima**: `apps/docs` en un CDN. Sin backend.
3. **Documentación + playground**: añades `apps/playground` en un hosting Node. Opcionalmente con credenciales de desarrollo; sin ellas funciona con datos simulados.
4. **Vitrina de producto**: añades `apps/cloud` como demo. Sigue sin necesitar backend.
5. **Plataforma gestionada**: añades `apps/api` con TLS, volumen persistente, secretos y CORS; más adelante se conecta `apps/cloud` a esa API.

### CI y releases

- `.github/workflows/ci.yml`: en cada push/PR a `main` ejecuta lint, typecheck, tests, build y las suites de PHP y Python.
- `.github/workflows/release.yml`: en push a `main`, Changesets crea el PR de versión o publica en npm cuando corresponde. Requiere el secreto `NPM_TOKEN` en GitHub.
- Las apps no se despliegan automáticamente desde estos workflows; hoy no hay configuración de Docker, Vercel, Fly ni similares en el repositorio.

## 6. Checklist antes de publicar algo

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build` en verde.
- [ ] Para `apps/docs`: revisar `site` en `astro.config.mjs` y publicar `apps/docs/dist`.
- [ ] Para `apps/playground`: definir variables solo en el servidor, no versionar `.env.local` y confirmar si se quiere API real o simulada.
- [ ] Para `apps/cloud`: recordar que sigue siendo una demo sin backend.
- [ ] Para `apps/api`: generar los tres secretos, fijar `DATABASE_PATH` a un volumen persistente, configurar `CORS_ALLOWED_ORIGINS`, `TRUSTED_PROXY_HOPS` y TLS, y programar copias de seguridad.
- [ ] Para npm: revisar los changesets pendientes y el `NPM_TOKEN` del workflow de release.

## 7. Límites actuales

- `apps/cloud` no está conectado a `apps/api`.
- Solo El Salvador tiene hosts de Wompi operativos; las regiones GT y PA fallan al iniciar en el SDK.
- `apps/api` usa SQLite y no está pensado para varias instancias concurrentes sin cambiar el almacenamiento.
- El playground llama a la API real de Wompi en enlaces de pago y modo de desarrollo si detecta credenciales en `.env.local`; el resto de secciones sigue siendo simulado.
- La documentación carga la fuente Archivo desde Google Fonts en tiempo de ejecución.
