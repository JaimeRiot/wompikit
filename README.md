# WompiKit

**SDK comunitario, componentes de interfaz y herramientas para integrar pagos con Wompi El Salvador.**

[![CI](https://github.com/JaimeRiot/wompikit/actions/workflows/ci.yml/badge.svg)](https://github.com/JaimeRiot/wompikit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@wompikit/core?label=npm)](https://www.npmjs.com/package/@wompikit/core)
[![MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)
[![Node](https://img.shields.io/badge/Node-22.12%2B-339933)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11.25.0-F69220)](https://pnpm.io/)
[![Sponsor](https://img.shields.io/github/sponsors/JaimeRiot?label=Patrocinar&logo=github)](https://github.com/sponsors/JaimeRiot)

[Descripción](#descripción-general) · [Inicio rápido](#inicio-rápido) · [Paquetes](#paquetes-y-sdks) · [Ejemplos](#ejemplos-de-uso) · [Límites](#límites-importantes) · [Patrocinadores](#patrocinadores) · [Documentación](#documentación)

> **Aviso de independencia:** WompiKit es un proyecto comunitario con licencia MIT. No es un SDK oficial y no cuenta con afiliación ni respaldo de Wompi ni de Bancolombia.
>
> **Cobertura:** actualmente solo El Salvador (`region: "sv"`) dispone de API operativa. Las regiones de Guatemala y Panamá se rechazan al iniciar el cliente para evitar fallos posteriores.

## Descripción general

Wompi ofrece una API REST para procesar pagos, pero no distribuye librerías mantenidas ni componentes listos para usar. WompiKit reúne esas piezas en módulos independientes:

- **Cobros y consultas:** enlaces de pago, cobros con tarjeta, tokenización y consulta de transacciones.
- **Confirmación segura:** verificación de la firma `wompi_hash` en notificaciones (webhooks), con control de duplicados y de ventana de tiempo.
- **Interfaz web:** formularios de tarjeta, flujo 3D Secure y checkout con carrito, cupones, envío e impuestos para React.
- **Operación y herramientas:** suscripciones, métricas, reglas de fraude, facturación electrónica de El Salvador (DTE), WhatsApp Business, generador de proyectos y herramienta de diagnóstico en consola.

Cada paquete se instala por separado. No es necesario adoptar todo el proyecto.

## Requisitos

- **Node.js:** `22.12 LTS`, `24` o `26+`. Se recomienda la versión 22 LTS.
- **pnpm:** `11.25.0`. Se activa con `corepack enable && corepack prepare pnpm@11.25.0 --activate`. También funciona npm.
- **Credenciales de Wompi El Salvador:** `Client ID`, `Client Secret` y `API Secret`, obtenidos en el portal de comercios.
- **Opcional:** PHP `8.1+` con Composer o Python `3.9+`, para los SDK alternativos.

## Inicio rápido

### 1. Crear un proyecto

```bash
npx create-wompikit@latest mi-tienda --template nextjs-app
cd mi-tienda
pnpm install
pnpm run dev
```

El generador también ofrece las plantillas `express-api` y `node-script`.

### 2. Configurar las credenciales

Se crea un archivo `.env` en la raíz del proyecto:

```ini
WOMPI_CLIENT_ID="<client_id>"
WOMPI_CLIENT_SECRET="<client_secret>"
WOMPI_WEBHOOK_SECRET="<api_secret>"
```

Estos valores permanecen exclusivamente en el servidor. No se incluyen en el navegador ni en el control de versiones. La región se define en el código: `new WompiClient({ region: "sv" })`.

### 3. Verificar la instalación

```bash
pnpm exec wompikit doctor
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks --secret secreto_de_prueba
```

`doctor` revisa credenciales, conexión y hora del servidor. El segundo comando envía una notificación firmada de prueba; si el secreto coincide, responde `HTTP 200` con `{"received":true,"event":"transaction.approved"}`.

Para probar cambios del repositorio, se clona, se compila con `pnpm install && pnpm build` y se genera el proyecto con la opción `--local`, que enlaza los paquetes locales mediante pnpm.

## Paquetes y SDKs

Los paquetes de TypeScript están publicados en npm. Los SDK de PHP y Python se instalan desde este repositorio.

| Paquete                 | Instalación                                   | Función principal                                       |
| ----------------------- | --------------------------------------------- | ------------------------------------------------------- |
| `@wompikit/types`       | `pnpm add @wompikit/types`                    | Definiciones de tipos para la API y sus eventos         |
| `@wompikit/core`        | `pnpm add @wompikit/core`                     | Cliente HTTP, OAuth2, reintentos y recursos             |
| `@wompikit/webhooks`    | `pnpm add @wompikit/webhooks`                 | Verificación de firma y lectura tipada de eventos       |
| `@wompikit/react`       | `pnpm add @wompikit/react`                    | Formulario de tarjeta, 3D Secure y hooks para React 18+ |
| `@wompikit/checkout`    | `pnpm add @wompikit/checkout @wompikit/react` | Carrito, cupones, envío, impuestos y confirmación       |
| `@wompikit/billing`     | `pnpm add @wompikit/billing`                  | Planes, suscripciones, facturas y portal                |
| `@wompikit/analytics`   | `pnpm add @wompikit/analytics`                | Métricas de ingresos y conciliación                     |
| `@wompikit/fraud-rules` | `pnpm add @wompikit/fraud-rules`              | Reglas, listas y límites de frecuencia                  |
| `@wompikit/dte`         | `pnpm add @wompikit/dte`                      | Documentos Tributarios Electrónicos (Hacienda SV)       |
| `@wompikit/whatsapp`    | `pnpm add @wompikit/whatsapp`                 | Comprobantes y plantillas por WhatsApp Business         |
| `@wompikit/cli`         | `pnpm add -D @wompikit/cli`                   | `doctor`, `listen`, `test webhook` y `replay`           |
| `create-wompikit`       | `pnpm create wompikit`                        | Generador de proyectos base                             |

### Módulo experimental: Integration Lab SV

`@wompikit/integration-lab` es un paquete **privado y experimental** del monorepo (no publicado en npm). Emula localmente la API REST y OAuth de Wompi El Salvador con estado determinista, checkout de simulación y webhooks firmados de prueba. No contacta con Wompi, no mueve dinero real y rechaza credenciales reales. Se inspira en la experiencia local de LocalStack, sin afiliación con LocalStack ni con Wompi.

```bash
pnpm --filter @wompikit/integration-lab build
node packages/integration-lab/dist/cli.js start
```

Consulta el [README del paquete](packages/integration-lab/README.md), la [guía en español](apps/docs/src/content/docs/es/guides/integration-lab.md) o el [registro de implementación](docs/integration-lab/implementation-log.md).

### Cómo visualizar el trabajo localmente

```bash
# 1) Emulador del Integration Lab SV (REST :4010, OAuth :4011)
pnpm --filter @wompikit/integration-lab build
node packages/integration-lab/dist/cli.js start

# 2) Playground modernizado + panel del Lab + editor de apariencia (:3001)
pnpm --filter @wompikit/playground build
pnpm --filter @wompikit/playground start

# 3) Documentación bilingüe (:4321)
pnpm --filter @wompikit/docs dev
```

| Superficie              | URL                                   | Qué observar                                                                   |
| ----------------------- | ------------------------------------- | ------------------------------------------------------------------------------ |
| Playground              | `http://127.0.0.1:3001/`              | Tokens `--wk-*`, navegación por pestañas, simulación local                     |
| Integration Lab SV (UI) | `http://127.0.0.1:3001/#lab`          | Escenarios, inspector de solicitudes, transacciones, webhooks y reloj virtual  |
| Apariencia              | `http://127.0.0.1:3001/#appearance`   | Editor visual, presets, claro/oscuro/sistema, exportación e importación segura |
| Lab REST / health       | `http://127.0.0.1:4010/_lab/health`   | Estado del emulador y versión de contrato                                      |
| Lab OAuth               | `http://127.0.0.1:4011/connect/token` | Credenciales de demostración `demo_client_id` / `demo_secret`                  |

El sistema de diseño compartido vive en `packages/theme` (`@wompikit/theme`, privado). Consulta la [guía de sistema de diseño y apariencia](apps/docs/src/content/docs/es/guides/design-system.md) y el [inventario visual](docs/uiux/visual-inventory.md).

### SDKs para otros lenguajes

| Lenguaje        | Alcance                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------- |
| **PHP 8.1+**    | Enlaces de pago, consultas y verificación de webhooks. Compatible con Laravel, Symfony y WordPress. |
| **Python 3.9+** | Sin dependencias externas. Enlaces de pago, consultas y verificación de webhooks.                   |

```bash
# PHP
composer config repositories.wompikit path ../wompikit/sdks/php
composer require wompikit/wompikit:@dev

# Python
pip install ./sdks/python
```

Para tokenización, 3D Secure y facturación se emplea el SDK de TypeScript o la API REST directa. El detalle de cada SDK está en [`sdks/php/README.md`](sdks/php/README.md) y [`sdks/python/README.md`](sdks/python/README.md).

## Ejemplos de uso

### Crear un enlace de pago

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv",
});

const enlace = await wompi.paymentLinks.create({
  nombreProducto: "Suscripción mensual",
  monto: 25.5, // En dólares (USD), no en centavos
  identificadorEnlaceComercio: "ORD-2026-0001",
  infoProducto: { descripcionProducto: "Acceso por un mes" },
  configuracion: { urlRedirect: "https://tienda.ejemplo.com/gracias" },
});

console.log(enlace.urlEnlace);
```

### Verificar una notificación de pago

```typescript
// Next.js App Router: app/api/wompi/webhook/route.ts
import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";

export async function POST(request: Request) {
  const rawBody = await request.text(); // Cuerpo original, sin procesar

  try {
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature: request.headers.get("wompi_hash") ?? "",
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
      tolerance: 300, // Ventana de 300 segundos
    });

    const evento = parseWebhook(payload);

    if (evento.type === "transaction.approved") {
      // Actualizar el estado del pedido en la base de datos
      console.log(evento.data.IdTransaccion, evento.data.Monto);
    }

    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "Firma inválida o expirada" }, { status: 400 });
  }
}
```

### Formulario de tarjeta en React

```tsx
import type { WompiClient } from "@wompikit/core";
import { WompiCardForm, WompiProvider } from "@wompikit/react";

export function FormularioTarjeta({ client }: { client: WompiClient }) {
  return (
    <WompiProvider client={client} locale="es">
      <WompiCardForm
        submitText="Procesar tarjeta"
        onSuccess={(token) => console.log(token.token)}
        onError={(error) => console.error(error.message)}
      />
    </WompiProvider>
  );
}
```

> **Seguridad:** el valor `clientSecret` permanece exclusivamente en el servidor. En producción, el proveedor de React se conecta a rutas del propio backend o utiliza enlaces de pago alojados.

### Comandos de consola

```bash
pnpm exec wompikit doctor
pnpm exec wompikit listen --port 4242 --forward-to http://localhost:3000/api/wompi/webhook
pnpm exec wompikit test webhook --target http://localhost:3000/api/wompi/webhook --type transaction.approved
pnpm exec wompikit replay tx_123 --target http://localhost:3000/api/wompi/webhook
```

## Flujo de un pago

1. El servidor crea un enlace de pago con WompiKit.
2. Se entrega el enlace al comprador.
3. El comprador completa el pago en Wompi.
4. Wompi envía una notificación firmada al servidor; WompiKit verifica la firma y se actualiza el pedido.

```mermaid
sequenceDiagram
  autonumber
  actor C as Comprador
  participant S as Servidor del comercio
  participant W as Wompi (api.wompi.sv)
  participant DB as Base de datos

  S->>W: POST /EnlacePago (con OAuth2)
  W-->>S: urlEnlace
  S-->>C: Entrega del enlace de pago
  C->>W: Pago completado en Wompi
  W-->>S: POST webhook firmado (wompi_hash)
  S->>S: verifyWebhookSignature + parseWebhook
  S->>DB: Registro del pago y actualización del pedido
  S-->>W: 200 OK
```

Para cobros con tarjeta desde el servidor, se tokeniza la tarjeta con `POST /Tokenizacion`, se crea la transacción y se confirma el resultado mediante consulta o notificación. Cada cobro con tarjeta guardada requiere el CVV del titular.

## Arquitectura

Los paquetes se organizan en capas con dependencias unidireccionales. Ninguna aplicación del repositorio es obligatoria para consumir las librerías en un proyecto externo.

```text
wompikit/
├── packages/    types, core, webhooks, react, checkout, billing, analytics,
│                fraud-rules, dte, whatsapp, cli, create-wompikit,
│                integration-lab (experimental, privado),
│                theme (sistema de diseño compartido, privado)
├── apps/        docs, playground, cloud, api
├── sdks/        php, python
└── docs/        DEPLOYMENT.md y documentación adicional
```

| Aplicación        | Puerto | Propósito                                                      |
| ----------------- | ------ | -------------------------------------------------------------- |
| `apps/docs`       | `4321` | Documentación bilingüe estática. Apta para CDN o GitHub Pages. |
| `apps/playground` | `3001` | Entorno interactivo con simulación local.                      |
| `apps/cloud`      | `3003` | Panel de muestra con datos ficticios. No procesa pagos.        |
| `apps/api`        | `4000` | Servicio REST con cifrado AES-256-GCM y SQLite.                |

La guía de despliegue se encuentra en [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Variables de entorno

Las variables se configuran únicamente en el servidor. Las plantillas están en `apps/api/.env.example` y `apps/playground/.env.example`.

| Variable                  | Uso                        | Obligatoria                                     |
| ------------------------- | -------------------------- | ----------------------------------------------- |
| `WOMPI_CLIENT_ID`         | SDKs, playground y API     | Para operar con Wompi                           |
| `WOMPI_CLIENT_SECRET`     | SDKs, playground y API     | Para operar con Wompi (solo servidor)           |
| `WOMPI_WEBHOOK_SECRET`    | Webhooks, playground y CLI | Recomendada                                     |
| `JWT_SECRET`              | API                        | Sí (mínimo 32 caracteres)                       |
| `WOMPIKIT_ENCRYPTION_KEY` | API                        | Sí (AES-256-GCM: 64 caracteres hex o 44 base64) |
| `PORTAL_SECRET`           | API                        | Sí                                              |
| `CORS_ALLOWED_ORIGINS`    | API                        | En producción                                   |
| `DATABASE_PATH`           | API                        | No (por defecto `:memory:`)                     |

## Límites importantes

- **Solo El Salvador.** Las regiones de Guatemala y Panamá se rechazan al iniciar el cliente.
- **Sin entorno sandbox separado.** El modo prueba se activa por comercio en el panel de Wompi; esas ventas no aparecen en los reportes.
- **Notificaciones solo para pagos aprobados.** No se envían avisos de pagos rechazados, pendientes, reembolsos ni disputas. Se recomienda consultar la transacción antes de marcar un pedido como pagado.
- **Sin cobro recurrente desatendido.** Cada cobro con tarjeta guardada requiere el CVV. Para suscripciones se emplea un enlace recurrente con afiliación del comprador.
- **Reembolsos, disputas y liquidaciones** se gestionan en el panel de Wompi, no por API.
- **Sin deduplicación automática en Wompi.** Aunque el SDK envía la cabecera `Idempotency-Key`, se debe validar el estado con `idExterno` antes de reenviar un cobro.
- **DTE sin firma ni transmisión.** Solo genera y valida el documento.
- **PHP y Python con cobertura parcial.** No incluyen tokenización, 3D Secure ni cobros recurrentes.
- **Panel de demostración con datos de ejemplo.** No está conectado a un backend real.
- **Documentación aún no publicada como sitio.** Por ahora vive en este repositorio.

La lista completa se mantiene en [limitaciones de la API](apps/docs/src/content/docs/es/guides/limitations.md).

## Credenciales seguras

- Guardar las claves solo en el servidor y en variables de entorno.
- No incluir archivos `.env` ni capturas con claves reales en el control de versiones.
- Verificar siempre la firma `wompi_hash` del cuerpo original antes de aceptar una notificación.
- Reportar vulnerabilidades de forma privada según [`SECURITY.md`](SECURITY.md), sin abrir un issue público.

## WordPress

El SDK de PHP permite crear enlaces de pago y recibir notificaciones en un plugin de WordPress:

1. Instalar el SDK de PHP desde `sdks/php` dentro del plugin.
2. Definir las credenciales en `wp-config.php`, fuera de la base de datos.
3. Registrar una ruta REST, por ejemplo `https://tienda.ejemplo.com/wp-json/wompikit/v1/webhook`.
4. Verificar la firma con `WebhookVerifier` antes de actualizar el pedido.
5. No exponer la clave secreta en HTML ni JavaScript.

Requiere PHP 8.1 o superior. Para tokenización, 3D Secure o pagos recurrentes, se emplea el SDK de TypeScript en un servicio aparte.

## Contribución

Las contribuciones se aceptan bajo los lineamientos de [`CONTRIBUTING.md`](CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) y [`SECURITY.md`](SECURITY.md).

Verificación local antes de abrir un pull request:

```bash
pnpm lint        # Estilo y formato con Biome
pnpm typecheck   # Comprobación de tipos
pnpm test        # Pruebas unitarias y de integración
pnpm build       # Compilación de paquetes y aplicaciones
```

Para cambios en paquetes publicables, generar un archivo de versionado con `pnpm changeset`. Se emplean [Conventional Commits](https://www.conventionalcommits.org/) (`feat`, `fix`, `docs`, `chore`, `test`, `refactor`) y se mantienen sincronizadas la documentación en español e inglés.

## Agradecimientos

Reconocimiento a quienes han contribuido a WompiKit con reportes, pruebas de reproducción y correcciones:

- [@dgerardoflores](https://github.com/dgerardoflores) (Gerardo Flores): reportes con pruebas de reproducción de los issues #22–#25 y corrección de `VelocityTracker.count()` con marcas de tiempo desordenadas (#30, PR #31).
- [@edgonzalez24](https://github.com/edgonzalez24) (Tux G.): reporte de #30 y corrección equivalente propuesta en el PR #32 (cerrado como duplicado del PR #31), y reporte de la divergencia de `WompiClientConfig` en la referencia de API (#34).

## Patrocinadores

Puedes financiar el mantenimiento de WompiKit en **[GitHub Sponsors](https://github.com/sponsors/JaimeRiot)**. Es un apoyo voluntario: no cambia la licencia MIT, no concede acceso exclusivo a funciones ni condiciona la hoja de ruta.

Cómo reconocemos a quienes patrocinan:

- **Insignia «Sponsor» de GitHub (automática):** aparece en tu perfil de GitHub y junto a tus comentarios en issues y pull requests del proyecto.
- **Avatares y perfil en este README:** se listan quienes patrocinan de forma **pública y activa**, con enlace a su perfil, actualizados por GitHub Actions. **Nunca se publican patrocinios privados** ni datos de facturación.
- **Privacidad bajo tu control:** puedes activar el modo privado en GitHub Sponsors en cualquier momento y tu entrada desaparece en la siguiente sincronización.

Guía completa y política de privacidad: [Patrocinar WompiKit](apps/docs/src/content/docs/es/community/sponsors.md).

<!-- SPONSORS:START -->
_Aún no hay patrocinios públicos activos. Sé la primera persona en apoyar el proyecto en [GitHub Sponsors](https://github.com/sponsors/JaimeRiot)._
<!-- SPONSORS:END -->

## Documentación

- [Guía de inicio](apps/docs/src/content/docs/es/index.mdx)
- [Instalación](apps/docs/src/content/docs/es/getting-started/installation.md)
- [Inicio rápido](apps/docs/src/content/docs/es/getting-started/quickstart.md)
- [Límites de la API](apps/docs/src/content/docs/es/guides/limitations.md)
- [Integration Lab SV (experimental)](apps/docs/src/content/docs/es/guides/integration-lab.md)
- [Sistema de diseño y apariencia](apps/docs/src/content/docs/es/guides/design-system.md)
- [Despliegue](docs/DEPLOYMENT.md)
- [Contribución](CONTRIBUTING.md) · [Patrocinar WompiKit](apps/docs/src/content/docs/es/community/sponsors.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Seguridad](SECURITY.md)

## Licencia

Distribuido bajo la licencia [MIT](LICENSE). Se permite usar, modificar y distribuir el código con la atribución correspondiente.

---

## English overview

WompiKit is an independent, MIT-licensed community toolkit for integrating **Wompi El Salvador** payments. It is not an official Wompi SDK.

- Install only the packages needed: `pnpm add @wompikit/core @wompikit/types @wompikit/webhooks`.
- Start a new project with `npx create-wompikit@latest my-store --template nextjs-app`.
- Covers payment links, card payments, webhook verification, checkout UI, subscriptions, analytics, fraud rules, electronic invoices and WhatsApp receipts.
- Community SDKs for PHP (8.1+) and Python (3.9+) are available from this repository.
- El Salvador only. See the [limitations](apps/docs/src/content/docs/en/guides/limitations.md) before going live.
- Community contributors are acknowledged in [Agradecimientos](#agradecimientos).
- Maintenance funding is available via [GitHub Sponsors](https://github.com/sponsors/JaimeRiot); public sponsors are listed in [Patrocinadores](#patrocinadores) and described in the [sponsor guide](apps/docs/src/content/docs/en/community/sponsors.md).

Licensed under [MIT](LICENSE).
