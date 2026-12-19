<div align="center">

# WompiKit

**SDK comunitario, componentes de interfaz y herramientas para integrar pagos con Wompi El Salvador.**

Un monorepo modular con librerías independientes para TypeScript, PHP y Python, pensado para equipos que necesitan construir integraciones de pago mantenibles sin repetir la misma infraestructura en cada proyecto.

[![CI](https://github.com/JaimeRiot/wompikit/actions/workflows/ci.yml/badge.svg)](https://github.com/JaimeRiot/wompikit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](https://opensource.org/licenses/MIT)
[![Node](https://img.shields.io/badge/Node-%3E%3D22.12-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11.25.0-F69220?style=for-the-badge&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Astro](https://img.shields.io/badge/Astro-5-BC52EE?style=for-the-badge&logo=astro&logoColor=white)](https://astro.build/)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Hono](https://img.shields.io/badge/Hono-4-E36002?style=for-the-badge&logo=hono&logoColor=white)](https://hono.dev/)
[![SQLite](https://img.shields.io/badge/SQLite-Drizzle-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://orm.drizzle.team/)
[![PHP](https://img.shields.io/badge/PHP-%3E%3D8.1-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![Python](https://img.shields.io/badge/Python-%3E%3D3.9-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Wompi El Salvador](https://img.shields.io/badge/Wompi-El%20Salvador-102A83?style=for-the-badge)](https://docs.wompi.sv)
[![Community](https://img.shields.io/badge/Proyecto-Comunitario-0E7A55?style=for-the-badge)](#licencia)

[Empieza aquí](#empieza-aquí) · [Arquitectura](#arquitectura) · [Librerías](#instalación-y-uso-de-cada-librería) · [Inicio rápido](#inicio-rápido-para-desarrolladores) · [Servidores](#instalación-en-servidores-y-plataformas) · [WordPress](#integración-en-php-y-wordpress) · [Contribución](#contribución) · [Licencia](#licencia)

</div>

---

> **Aviso de independencia.** WompiKit no es un SDK oficial de Wompi ni de Bancolombia. Es un proyecto comunitario con licencia MIT. Wompi y sus marcas pertenecen a sus respectivos titulares.
>
> **Cobertura geográfica.** Solo El Salvador (`region: "sv"`) tiene hosts de Wompi operativos. El SDK rechaza Guatemala y Panamá al iniciar en lugar de fallar más tarde; consulta [Limitaciones de la API](apps/docs/src/content/docs/es/guides/limitations.md).

## Empieza aquí

Los paquetes de WompiKit aún no están publicados en npm: `pnpm add @wompikit/...` y `npx create-wompikit` devuelven 404 hasta el primer release. Para probar la integración hoy desde este repositorio:

```bash
# 1. Clona y compila el monorepo (Node.js ^22.12, ^24 o >=26 y pnpm 11.25)
git clone https://github.com/JaimeRiot/wompikit.git
cd wompikit
pnpm install && pnpm build

# 2. Genera un proyecto Next.js enlazado a los paquetes locales
node packages/create-wompikit/dist/index.js mi-tienda --template nextjs-app --local

# 3. Instala y arranca el proyecto (escucha en http://localhost:3000)
cd mi-tienda
pnpm install
pnpm run dev

# 4. En otra terminal, envía un webhook firmado al endpoint generado
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks --secret tu_webhook_secret_aqui

# 5. Cuando tengas credenciales reales de Wompi, reemplázalas en .env y diagnostica
pnpm exec wompikit doctor
```

El paso 4 debe responder `HTTP 200` con `{"received":true,"event":"transaction.approved"}` sin credenciales reales: los valores de ejemplo de `.env` comparten el secreto. Si Next.js muestra otro puerto porque `3000` está ocupado, usa el que indique la consola. `--local` requiere pnpm y escribe las dependencias como `link:` hacia `packages/*`, más un `pnpm-workspace.yaml` con `overrides` para que resuelvan sus dependencias internas. Guía paso a paso en [`apps/docs/src/content/docs/es/getting-started/installation.md`](apps/docs/src/content/docs/es/getting-started/installation.md) y [`guides/cli.md`](apps/docs/src/content/docs/es/guides/cli.md).

## Tabla de contenido

1. [Empieza aquí](#empieza-aquí)
2. [Por qué existe WompiKit](#por-qué-existe-wompikit)
3. [Estado del proyecto](#estado-del-proyecto)
4. [Arquitectura](#arquitectura)
5. [Instalación y uso de cada librería](#instalación-y-uso-de-cada-librería)
6. [Inicio rápido para desarrolladores](#inicio-rápido-para-desarrolladores)
7. [Flujo de un pago](#flujo-de-un-pago)
8. [Aplicaciones del monorepo](#aplicaciones-del-monorepo)
9. [Instalación en servidores y plataformas](#instalación-en-servidores-y-plataformas)
10. [Integración en PHP y WordPress](#integración-en-php-y-wordpress)
11. [Variables de entorno](#variables-de-entorno)
12. [Límites conocidos](#límites-conocidos)
13. [Contribución](#contribución)
14. [Licencia](#licencia)

## Por qué existe WompiKit

Wompi ofrece una API REST funcional para cobrar en El Salvador, pero no incluye SDKs oficiales mantenidos para TypeScript, PHP o Python, ni componentes de interfaz listos para incrustar, ni utilidades de depuración local. Cada equipo que integra la pasarela termina resolviendo por su cuenta los mismos problemas:

- Autenticación OAuth2 con caché de tokens y renovación concurrente.
- Reintentos seguros en lecturas y manejo consistente de errores.
- Validación criptográfica de notificaciones `wompi_hash` con protección contra repetición.
- Formularios de tarjeta, tokenización y flujo 3D Secure.
- Cálculo de totales, cupones, envíos y estados de checkout.
- Suscripciones, prorrateo, reintentos de cobro y conciliación.
- Herramientas para escuchar webhooks en desarrollo sin depender de un servidor público.

WompiKit concentra esas piezas en un monorepo con responsabilidades separadas. El objetivo no es ocultar la API de Wompi, sino ofrecer una capa tipada, comprobable y documentada que respete los límites reales de la pasarela. El proyecto es comunitario, usa licencia MIT y separa claramente lo que es una librería de lo que es una aplicación de demostración.

La documentación detallada de la API, sus restricciones y los flujos soportados está en [`apps/docs`](apps/docs/src/content/docs/es/index.mdx) y en [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Estado del proyecto

| Área                                                               | Estado                   | Notas                                                                                           |
| ------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------- |
| `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks`          | Estable (`1.x`)          | Cliente tipado, validación Zod, firma HMAC y protección contra repetición                       |
| `@wompikit/react`, `@wompikit/checkout`                            | Estable (`1.x`)          | Componentes accesibles y flujo de checkout con carrito, cupones y envío                         |
| `@wompikit/cli`, `create-wompikit`                                 | Activo (`0.1.x`)         | Diagnóstico, receptor local de webhooks y generación de proyectos                               |
| `@wompikit/billing`, `analytics`, `fraud-rules`, `dte`, `whatsapp` | Activo (`0.1.x`–`0.2.x`) | Módulos de operación con cobertura de pruebas propia                                            |
| `sdks/php`, `sdks/python`                                          | Paridad parcial          | Cubren enlaces de pago, transacciones y webhooks; el SDK TypeScript tiene la cobertura completa |
| `apps/docs`, `apps/playground`, `apps/cloud`                       | Activo                   | Documentación bilingüe, entorno de prueba y panel de demostración                               |
| `apps/api`                                                         | Beta privada             | Backend multi-tenant con Hono, Drizzle y SQLite; no está conectado a `apps/cloud`               |

El estado de integración continua se refleja en el badge superior. Las verificaciones locales son `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`.

## Arquitectura

WompiKit se organiza en capas con dependencias unidireccionales. Cada librería puede instalarse y usarse por separado; ninguna aplicación del monorepo es necesaria para consumir los paquetes.

```mermaid
flowchart TB
  subgraph Comercio["Proyecto del comercio"]
    direction TB
    UI["@wompikit/react<br/>@wompikit/checkout"]
    Base["@wompikit/types<br/>@wompikit/core<br/>@wompikit/webhooks"]
    Ops["@wompikit/billing<br/>@wompikit/analytics<br/>@wompikit/fraud-rules<br/>@wompikit/dte<br/>@wompikit/whatsapp"]
    UI --> Base
    Ops --> Base
  end

  Wompi["API de Wompi El Salvador<br/>api.wompi.sv · id.wompi.sv"]
  Base -->|OAuth2 + HTTPS| Wompi

  subgraph Monorepo["Aplicaciones del monorepo"]
    Docs["apps/docs<br/>Estático · :4321"]
    Play["apps/playground<br/>Next.js · :3001"]
    Cloud["apps/cloud<br/>Demo · :3003"]
    API["apps/api<br/>Hono + SQLite · :4000"]
    CLI["@wompikit/cli<br/>listen · :4242"]
  end

  Play -->|simulación local| UI
  Play -->|enlaces de pago con credenciales| Wompi
  API --> Wompi
  Docs -.->|documenta| Base
  Cloud -.->|demostración sin backend| UI
  CLI -.->|pruebas locales| Base
```

### Capas y modularidad

| Capa              | Paquetes                                                           | Responsabilidad                                                          | Depende de                                  |
| ----------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------- |
| Fundación         | `@wompikit/types`                                                  | Contratos TypeScript de la API y de los eventos                          | —                                           |
| Integración       | `@wompikit/core`, `@wompikit/webhooks`                             | Cliente HTTP, OAuth2, reintentos, validación de firma y eventos          | `types`                                     |
| Interfaz          | `@wompikit/react`, `@wompikit/checkout`                            | Formulario de tarjeta, 3D Secure, estados de pago y checkout             | `core`, `types`                             |
| Operación         | `@wompikit/billing`, `analytics`, `fraud-rules`, `dte`, `whatsapp` | Suscripciones, métricas, riesgo, documentos tributarios y notificaciones | `core`, `billing` o `types` según el módulo |
| Herramientas      | `@wompikit/cli`, `create-wompikit`                                 | Diagnóstico, receptor de webhooks, pruebas firmadas y scaffolding        | `core`, `webhooks`, `types`                 |
| Aplicaciones      | `apps/docs`, `apps/playground`, `apps/cloud`, `apps/api`           | Documentación, entorno de prueba, demostración y backend gestionado      | Paquetes del workspace                      |
| SDKs alternativos | `sdks/php`, `sdks/python`                                          | Implementaciones independientes para backends PHP y Python               | Ninguna dependencia del workspace           |

### Principios de diseño

- **Separación por responsabilidad.** La validación de red, la criptografía, la interfaz y la lógica de negocio viven en paquetes distintos. Un proyecto que solo necesita crear enlaces de pago instala `@wompikit/core` y `@wompikit/types`; no arrastra React ni módulos de facturación.
- **Dependencias explícitas.** Los paquetes internos usan `workspace:*` y Turborepo compila primero las dependencias (`dependsOn: ["^build"]`). En consumo externo, cada paquete declara sus dependencias publicadas.
- **Sin estado compartido entre aplicaciones.** `apps/cloud` y `apps/playground` no comparten proceso ni base de datos con `apps/api`. Las librerías se integran en el proyecto del comercio y usan sus propias credenciales.
- **Límites de Wompi visibles.** El código falla rápido cuando una operación no es soportada por la API real, por ejemplo regiones sin hosts activos o cobros desatendidos con token. Esos límites están documentados en [Limitaciones de la API](apps/docs/src/content/docs/es/guides/limitations.md).
- **Construcción reproducible.** Todos los paquetes se compilan con `tsup` a `dist/`, las aplicaciones usan Next.js o Astro y el monorepo se valida con `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`.

### Mapa del repositorio

```text
wompikit/
├── packages/
│   ├── types/               Contratos de la API de Wompi y eventos
│   ├── core/                Cliente HTTP, OAuth2, reintentos y recursos
│   ├── webhooks/            Firma HMAC-SHA256, anti-repetición y parser
│   ├── cli/                 Comandos wompikit (doctor, listen, test, replay)
│   ├── create-wompikit/     Plantillas nextjs-app, express-api y node-script
│   ├── react/               WompiProvider, WompiCardForm, 3DS y hooks
│   ├── checkout/            CheckoutProvider, WompiCheckout, carrito y cupones
│   ├── billing/             Planes, suscripciones, prorrateo, dunning y portal
│   ├── analytics/           MRR, ARR, cohortes y conciliación de liquidaciones
│   ├── fraud-rules/         Motor de reglas, listas y seguimiento de velocidad
│   ├── dte/                 Construcción y validación de DTE para Hacienda SV
│   └── whatsapp/            Cliente de WhatsApp Business y plantillas
├── apps/
│   ├── docs/                Documentación bilingüe con Astro Starlight
│   ├── playground/          Entorno de prueba interactivo con datos simulados
│   ├── cloud/               Panel de demostración sin backend
│   └── api/                 Backend multi-tenant con Hono y SQLite
├── sdks/
│   ├── php/                 SDK comunitario para PHP
│   └── python/              SDK comunitario para Python
├── docs/
│   └── DEPLOYMENT.md        Puertos, integración y modelo de despliegue
└── .github/workflows/       CI, CodeQL, Dependency Review y release con Changesets
```

## Instalación y uso de cada librería

Todas las librerías npm comparten los mismos requisitos: Node.js `^22.12.0`, `^24.0.0` o `>=26.0.0` y pnpm `11.25.0` (recomendado). Los paquetes aún no están publicados en npm: los comandos `pnpm add` de la tabla describen la instalación cuando salga el primer release. Hoy, desde el repositorio, usa `create-wompikit --local` o enlaza los paquetes con `link:` y `overrides` (consulta [Empieza aquí](#empieza-aquí) e [Instalación](apps/docs/src/content/docs/es/getting-started/installation.md)).

| Paquete                 | Instalación                                    | Uso principal                                            |
| ----------------------- | ---------------------------------------------- | -------------------------------------------------------- |
| `@wompikit/types`       | `pnpm add @wompikit/types`                     | Tipos de la API, entradas, salidas y eventos             |
| `@wompikit/core`        | `pnpm add @wompikit/core`                      | Cliente HTTP, OAuth2, reintentos y recursos de Wompi     |
| `@wompikit/webhooks`    | `pnpm add @wompikit/webhooks`                  | Validación de firma, anti-repetición y parser de eventos |
| `@wompikit/react`       | `pnpm add @wompikit/react`                     | Formulario de tarjeta, 3D Secure y hooks de React        |
| `@wompikit/checkout`    | `pnpm add @wompikit/checkout @wompikit/react`  | Checkout completo con carrito, cupones y envío           |
| `@wompikit/billing`     | `pnpm add @wompikit/billing`                   | Planes, suscripciones, facturas y reintentos             |
| `@wompikit/analytics`   | `pnpm add @wompikit/analytics`                 | Métricas de ingresos, cohortes y conciliación            |
| `@wompikit/fraud-rules` | `pnpm add @wompikit/fraud-rules`               | Evaluación de riesgo con reglas y listas                 |
| `@wompikit/dte`         | `pnpm add @wompikit/dte`                       | Construcción y validación de DTE de El Salvador          |
| `@wompikit/whatsapp`    | `pnpm add @wompikit/whatsapp`                  | Mensajes y plantillas de WhatsApp Business               |
| `@wompikit/cli`         | `pnpm add -D @wompikit/cli` o `npx wompikit`   | Diagnóstico y pruebas locales                            |
| `create-wompikit`       | `pnpm create wompikit` o `npx create-wompikit` | Generador de proyectos                                   |

### @wompikit/types

Contratos canónicos de la API. No incluye lógica de red ni dependencias de ejecución.

```bash
pnpm add @wompikit/types
```

```typescript
import type { PaymentLinkOutput, TokenizeCardOutput, WompiRegion } from "@wompikit/types";

const region: WompiRegion = "sv";
const mask = (token: TokenizeCardOutput) => token.tarjetaEnmascarada;
```

### @wompikit/core

Cliente principal de Wompi. Gestiona OAuth2 con una única renovación en curso, reintentos exponenciales en lecturas, cabecera `Idempotency-Key` en escrituras y validación previa con Zod.

```bash
pnpm add @wompikit/core @wompikit/types
```

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv",
});

const enlace = await wompi.paymentLinks.create({
  nombreProducto: "Suscripción mensual",
  monto: 25.5, // USD, no centavos
  identificadorEnlaceComercio: "ORD-2026-0001",
  infoProducto: { descripcionProducto: "Acceso por un mes" },
  configuracion: { urlRedirect: "https://tienda.ejemplo.com/gracias" },
});

console.log(enlace.urlEnlace);
```

Recursos expuestos: `paymentLinks`, `recurring`, `transactions`, `tokenization`, `qr`, `bitcoin`, `quickPay`, `account`, `business`, `tapOnPhone`, `mpos`, `statistics`, `receipts` e `isoRegions`. La creación y el listado de tokens se documentan en la [guía de tokenización](apps/docs/src/content/docs/es/guides/tokenization.md).

### @wompikit/webhooks

Verifica la firma `wompi_hash` con comparación de tiempo constante, aplica una ventana de tolerancia de 300 segundos contra eventos repetidos y convierte el contenido en un evento tipado.

```bash
pnpm add @wompikit/webhooks
```

```typescript
import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";

const payload = verifyWebhookSignature({
  payload: rawBody, // cuerpo crudo, sin parsear
  signature: request.headers.get("wompi_hash") ?? "",
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
  tolerance: 300,
});

const event = parseWebhook(payload);

if (event.type === "transaction.approved") {
  console.log(event.data.IdTransaccion, event.data.Monto);
}
```

### @wompikit/react

Componentes y hooks para React 18 o superior. Incluye `WompiProvider`, `WompiCardForm`, `WompiThreeDsChallenge`, `WompiStatus`, `WompiQuickPayButton`, `WompiRedirectHandler`, `useWompiCard`, `usePaymentLink` y `useTransactionStatus`.

```bash
pnpm add @wompikit/react
```

```tsx
import { WompiCardForm, WompiProvider } from "@wompikit/react";

export function Tarjeta() {
  return (
    <WompiProvider clientId={clientId} clientSecret={clientSecret} locale="es">
      <WompiCardForm
        submitText="Tokenizar tarjeta"
        onSuccess={(token) => console.log(token.token)}
        onError={(error) => console.error(error.message)}
      />
    </WompiProvider>
  );
}
```

> **Seguridad.** No pases `clientSecret` al navegador en producción. Usa `WompiProvider` con un objeto `client` respaldado por tu backend, o utiliza enlaces de pago y checkout alojado.

### @wompikit/checkout

Flujo de checkout con carrito, cupones, envío, cálculo de impuestos y confirmación. No aprueba pagos por sí solo: exige un manejador `onProcessPayment` o la simulación explícita `simulatePayment`.

```bash
pnpm add @wompikit/checkout @wompikit/react
```

```tsx
import { CheckoutProvider, WompiCheckout } from "@wompikit/checkout";
import { WompiProvider } from "@wompikit/react";

<WompiProvider clientId={clientId} clientSecret={clientSecret}>
  <CheckoutProvider initialItems={items} shippingOptions={shippingOptions} taxRate={0.13}>
    <WompiCheckout
      title="Mi tienda"
      onProcessPayment={async ({ token, total, customerEmail }) => {
        const res = await fetch("/api/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: token.token, total, customerEmail }),
        });
        return res.json(); // { success, authCode?, message? }
      }}
    />
  </CheckoutProvider>
</WompiProvider>;
```

### @wompikit/billing

Motor de planes, suscripciones, prorrateo, facturas, reintentos y portal de clientes. Incluye adaptadores de almacenamiento en memoria, SQLite y PostgreSQL.

```bash
pnpm add @wompikit/billing
```

```typescript
import { BillingEngine, MemoryAdapter } from "@wompikit/billing";

const billing = new BillingEngine({ storage: new MemoryAdapter() });

const plan = await billing.createPlan({
  name: "Pro",
  interval: "month",
  amount: 29,
  currency: "USD",
});

const customer = await billing.createCustomer({
  email: "cliente@ejemplo.com",
  name: "Cliente Ejemplo",
});

const { subscription } = await billing.createSubscription({
  customerId: customer.id,
  planId: plan.id,
});
```

> **Límite de Wompi SV.** No existe un cobro recurrente desatendido con token almacenado. `BillingEngine` no simula ese cobro: devuelve `BillingChargeUnsupportedError` cuando falta un manejador `chargeCustomer`. Para cobros reales, implementa ese manejador con un flujo soportado (`EnlacePagoRecurrente` con afiliación del cliente o `TokenizadaSin3Ds` con CVV por cobro) o usa la facturación con confirmación del cliente.

### @wompikit/analytics

Cálculos en centavos para métricas de ingresos recurrentes, cohortes y conciliación entre transacciones y liquidaciones.

```bash
pnpm add @wompikit/analytics
```

```typescript
import { calculateRevenueMetrics, reconcileSettlement } from "@wompikit/analytics";

const metrics = calculateRevenueMetrics({ subscriptions, plans });
console.log(metrics.mrrCents, metrics.arrCents, metrics.activeSubscriptionsCount);

const reconciliation = reconcileSettlement({
  settlementItems: settlements,
  ledgerItems: ledger,
});
console.log(reconciliation.matchRate, reconciliation.discrepancies);
```

### @wompikit/fraud-rules

Motor de evaluación de riesgo con reglas encadenables, listas de bloqueo y permitidos, umbrales configurables y seguimiento de velocidad.

```bash
pnpm add @wompikit/fraud-rules
```

```typescript
import { FraudEngine, rule } from "@wompikit/fraud-rules";

const engine = new FraudEngine({
  rules: [rule("Monto alto").when("amountCents", ">=", 100000).setAction("manual_review", 40)],
});

const result = engine.evaluate({
  amountCents: 150000,
  currency: "USD",
  region: "sv",
  customerEmail: "cliente@ejemplo.com",
});

console.log(result.action, result.score, result.level);
```

### @wompikit/dte

Construcción y validación de Documentos Tributarios Electrónicos para Hacienda El Salvador. Incluye numeración de control, cálculo de impuestos, conversión a letras y validación con Zod.

```bash
pnpm add @wompikit/dte
```

```typescript
import { buildFacturaElectronica, validateDte } from "@wompikit/dte";

const dte = buildFacturaElectronica({
  emisor: {
    nit: "06140101234567",
    nrc: "123456-7",
    nombre: "Mi Comercio, S.A. de C.V.",
    codActividad: "62010",
    descActividad: "Programación informática",
    direccion: { departamento: "06", municipio: "14", complemento: "San Salvador" },
    telefono: "2222-2222",
    correo: "facturacion@ejemplo.com",
  },
  receptor: { tipoDocumento: "13", numDocumento: "01234567-8", nombre: "Cliente Ejemplo" },
  items: [{ descripcion: "Servicio mensual", precioUni: 29, cantidad: 1 }],
});

const validacion = validateDte(dte);
```

### @wompikit/whatsapp

Cliente para la API de WhatsApp Business con normalización de teléfonos de Centroamérica, envío de texto, plantillas y puente desde webhooks de Wompi.

```bash
pnpm add @wompikit/whatsapp
```

```typescript
import { WhatsAppClient } from "@wompikit/whatsapp";

const whatsapp = new WhatsAppClient({
  accessToken: process.env.WHATSAPP_TOKEN!,
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID!,
});

await whatsapp.sendPaymentReceipt("+50370000000", {
  transactionId: "tx_sv_883910",
  amount: "25.50",
  currency: "USD",
  customerName: "Cliente Ejemplo",
  productName: "Suscripción mensual",
});
```

### @wompikit/cli

Herramienta de línea de comandos para diagnosticar la configuración, recibir webhooks en local y enviar eventos firmados de prueba.

```bash
# Dentro de un proyecto generado con --local
pnpm exec wompikit --help

# Cuando el paquete esté publicado
pnpm add -D @wompikit/cli
npx wompikit --help
```

```bash
wompikit doctor
wompikit listen --port 4242 --forward-to http://localhost:3000/api/webhooks
wompikit test webhook --target http://localhost:3000/api/webhooks --type transaction.approved
wompikit replay tx_123 --target http://localhost:3000/api/webhooks
```

`doctor` lee el `.env` del directorio actual, comprueba que las variables existan, pide un token OAuth para verificar que las credenciales son válidas y revisa conectividad y reloj. `listen` escucha en `127.0.0.1:4242` por defecto; si se configura `--secret` o `WOMPI_WEBHOOK_SECRET` (entorno o `.env`), rechaza solicitudes sin `wompi_hash` con código 400, y para recibir eventos desde Wompi se expone mediante un túnel. `test webhook` y `replay` firman con `--secret`, `WOMPI_WEBHOOK_SECRET` o el `.env`; si no hay secreto fallan con un mensaje claro en lugar de usar una clave de demostración. La generación de proyectos vive en `create-wompikit`; `wompikit` no tiene comando `init`.

### create-wompikit

Generador de proyectos con tres plantillas: `nextjs-app`, `express-api` y `node-script`. Las plantillas Express y Node cargan `.env` con `node --env-file=.env`; Next.js lo hace automáticamente.

```bash
# Desde un clon compilado del monorepo (paquetes aún sin publicar en npm)
node packages/create-wompikit/dist/index.js mi-proyecto-pagos --template nextjs-app --local

# Cuando el generador esté publicado
npx create-wompikit mi-proyecto-pagos
# o
pnpm create wompikit
```

`--local` enlaza `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks` y `@wompikit/cli` con `link:` a este monorepo y escribe `pnpm-workspace.yaml` con los `overrides` necesarios. Requiere pnpm y `pnpm build` previo.

### SDK comunitario para PHP

Compatible con PHP 8.1+ y frameworks modernos como Laravel, Symfony y WordPress. Cubre enlaces de pago, consulta de transacciones, peticiones genéricas y verificación de webhooks.

```bash
# Aún no publicado en Packagist: usa un repositorio de tipo path o copia el directorio
composer config repositories.wompikit path ../wompikit/sdks/php
composer require wompikit/wompikit:@dev
```

```php
<?php
use WompiKit\WompiClient;

$client = new WompiClient(
    appId: getenv("WOMPI_APP_ID"),
    apiKey: getenv("WOMPI_API_KEY"),
    secretKey: getenv("WOMPI_SECRET_KEY"),
    region: "sv"
);

$link = $client->createPaymentLink([
    "identificadorEnlaceComercio" => "order-101",
    "monto" => 25.00,
    "nombreProducto" => "Suscripción mensual",
    "formaPago" => ["permitirTarjetaCreditoDebido" => true],
]);

echo $link["urlEnlace"];
```

Consulta [`sdks/php/README.md`](sdks/php/README.md) para manejo de excepciones tipadas, idempotencia y verificación de webhooks.

### SDK comunitario para Python

Sin dependencias externas: utiliza solo la biblioteca estándar de Python 3.9+.

```bash
# Aún no publicado en PyPI: instala desde el repositorio
pip install ./sdks/python
```

```python
from wompikit import WompiClient

client = WompiClient(
    app_id="your-app-id",
    api_key="your-api-key",
    secret_key="your-secret-key",
    region="sv",
)

link = client.payment_links.create({
    "identificadorEnlaceComercio": "order-101",
    "monto": 25.00,
    "nombreProducto": "Suscripción mensual",
    "formaPago": {"permitirTarjetaCreditoDebido": True},
})

print(link["urlEnlace"])
```

Consulta [`sdks/python/README.md`](sdks/python/README.md) para paginación, excepciones y verificación de webhooks.

## Inicio rápido para desarrolladores

### 1. Requisitos

- Node.js `^22.12.0`, `^24.0.0` o `>=26.0.0`.
- pnpm `11.25.0` (`corepack enable && corepack prepare pnpm@11.25.0 --activate`).
- Credenciales de un aplicativo de Wompi El Salvador (`Client ID`, `Client Secret` y `API Secret`).
- Opcional: PHP 8.1+ con Composer, o Python 3.9+ para los SDKs alternativos.

### 2. Crear un proyecto nuevo

```bash
# Desde un clon compilado del monorepo (los paquetes aún no están en npm)
node packages/create-wompikit/dist/index.js mi-tienda --template nextjs-app --local
cd mi-tienda
pnpm install
pnpm run dev
```

El generador crea una aplicación con las dependencias de WompiKit, una ruta de webhook y las variables de entorno necesarias. `--local` enlaza los paquetes del monorepo con `link:`; cuando los paquetes estén publicados podrás usar `npx create-wompikit mi-tienda`.

### 3. O instalar manualmente

Para un backend Node.js o un proyecto Next.js existente, cuando los paquetes estén publicados en npm:

```bash
pnpm add @wompikit/core @wompikit/types @wompikit/webhooks
```

Para añadir interfaz de pago:

```bash
pnpm add @wompikit/react @wompikit/checkout
```

Mientras los paquetes no estén en npm, enlázalos con `link:` y `overrides` como se describe en [Instalación](apps/docs/src/content/docs/es/getting-started/installation.md).

### 4. Configurar variables de entorno

```bash
# .env (solo en el servidor; nunca en el navegador)
WOMPI_CLIENT_ID=tu_client_id
WOMPI_CLIENT_SECRET=tu_client_secret
WOMPI_WEBHOOK_SECRET=tu_webhook_secret
```

### 5. Crear el primer enlace de pago

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv",
});

const enlace = await wompi.paymentLinks.create({
  nombreProducto: "Curso de integración de pagos",
  monto: 49,
  identificadorEnlaceComercio: "ORD-001",
  configuracion: { urlRedirect: "https://tienda.ejemplo.com/gracias" },
});

console.log(enlace.urlEnlace);
```

### 6. Recibir la confirmación del pago

```typescript
// app/api/wompi/webhook/route.ts (Next.js App Router)
import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";

export async function POST(request: Request) {
  const rawBody = await request.text();

  try {
    const payload = verifyWebhookSignature({
      payload: rawBody,
      signature: request.headers.get("wompi_hash") ?? "",
      secret: process.env.WOMPI_WEBHOOK_SECRET!,
      tolerance: 300,
    });

    const event = parseWebhook(payload);

    if (event.type === "transaction.approved") {
      // Marca el pedido como pagado en tu base de datos
      console.log(event.data.IdTransaccion, event.data.Monto);
    }

    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "Firma inválida o expirada" }, { status: 400 });
  }
}
```

### 7. Probar en desarrollo

```bash
# En un proyecto generado: lee WOMPI_WEBHOOK_SECRET de .env
pnpm exec wompikit test webhook --target http://localhost:3000/api/wompi/webhook

# Desde un clon del monorepo
node packages/cli/dist/index.js test webhook \
  --target http://localhost:3000/api/wompi/webhook \
  --secret tu_webhook_secret

# Escuchar webhooks y reenviarlos
pnpm exec wompikit listen --port 4242 --forward-to http://localhost:3000/api/wompi/webhook
```

El secreto se toma de `--secret`, de `WOMPI_WEBHOOK_SECRET` o del `.env` del directorio actual; si no hay ninguno, el comando falla con un mensaje claro. Wompi no dispone de un host de pruebas separado: el modo desarrollo se activa por negocio en el panel de Wompi. El indicador fiable es `estaProductivo` de `business.get()` (`false` significa modo desarrollo); no uses `esReal` para distinguir una transacción de prueba. Consulta [Limitaciones de la API](apps/docs/src/content/docs/es/guides/limitations.md) para el detalle.

### 8. Levantar el monorepo completo

```bash
git clone https://github.com/JaimeRiot/wompikit.git
cd wompikit
pnpm install
pnpm build
```

| Servicio              | Puerto | Comando                                  | Requisitos                                               |
| --------------------- | ------ | ---------------------------------------- | -------------------------------------------------------- |
| Documentación         | `4321` | `pnpm --filter @wompikit/docs dev`       | Ninguno                                                  |
| Playground            | `3001` | `pnpm --filter @wompikit/playground dev` | Opcional: credenciales de Wompi en `.env.local`          |
| Panel de demostración | `3003` | `pnpm --filter @wompikit/cloud dev`      | Ninguno                                                  |
| API multi-tenant      | `4000` | `pnpm --filter @wompikit/api dev`        | `JWT_SECRET`, `WOMPIKIT_ENCRYPTION_KEY`, `PORTAL_SECRET` |
| CLI `listen`          | `4242` | `node packages/cli/dist/index.js listen` | Ninguno; escucha solo en `127.0.0.1`                     |

Verificaciones del monorepo:

```bash
pnpm lint        # Biome: formato y reglas estáticas
pnpm typecheck   # TypeScript en todos los paquetes y aplicaciones
pnpm test        # Vitest en paquetes y API; suites PHP y Python en CI
pnpm build       # tsup, Next.js y Astro
```

## Flujo de un pago

```mermaid
sequenceDiagram
  autonumber
  actor C as Comprador
  participant S as Servidor del comercio
  participant W as Wompi (api.wompi.sv)
  participant DB as Base de datos

  S->>W: POST /EnlacePago con OAuth2
  W-->>S: urlEnlace
  S-->>C: Comparte el enlace de pago
  C->>W: Completa el pago en Wompi
  W-->>S: POST webhook firmado (wompi_hash)
  S->>S: verifyWebhookSignature + parseWebhook
  S->>DB: Registra el pago y actualiza el pedido
  S-->>W: 200 OK
```

Para cobros con tarjeta desde el backend, el flujo es equivalente: se tokeniza la tarjeta con `POST /Tokenizacion`, se crea la transacción con `transactions.create` o `transactions.create3DS` y se confirma el resultado por consulta o por webhook. Cada cobro con tarjeta tokenizada requiere el CVV; no existe cobro recurrente desatendido con token.

## Aplicaciones del monorepo

| Aplicación        | Puerto | Qué hace                                                                                                             | Runtime necesario                         |
| ----------------- | ------ | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `apps/docs`       | `4321` | Documentación bilingüe con búsqueda Pagefind                                                                         | Ninguno en producción: archivos estáticos |
| `apps/playground` | `3001` | Pago guiado, enlaces, tokenización, notificaciones y 3D Secure con datos simulados                                   | Node.js por sus rutas `/api/*`            |
| `apps/cloud`      | `3003` | Panel de demostración con datos de ejemplo; no procesa pagos ni guarda credenciales                                  | Node.js o exportación estática            |
| `apps/api`        | `4000` | Backend multi-tenant con autenticación, credenciales cifradas, enlaces, transacciones, billing, analítica y webhooks | Node.js y volumen persistente para SQLite |

### Documentación (`apps/docs`)

Sitio Astro Starlight con contenido en español e inglés, guías de inicio, tokenización, webhooks, pagos recurrentes, limitaciones y referencia de API. El resultado del build es un directorio estático en `apps/docs/dist`.

```bash
pnpm --filter @wompikit/docs build
pnpm --filter @wompikit/docs preview
```

### Playground (`apps/playground`)

Entorno interactivo para probar los componentes sin credenciales. La tokenización, el pago guiado y 3D Secure usan un cliente simulado en el navegador. Las rutas `/api/dev-mode`, `/api/payment-link` y `/api/webhooks` viven en el servidor de Next.js; si existen credenciales en `.env.local`, las dos primeras consultan la API real de Wompi. Copia [`apps/playground/.env.example`](apps/playground/.env.example) si quieres configurarlas.

### Panel de demostración (`apps/cloud`)

Aplicación Next.js con resumen, enlaces de pago, transacciones, tarjetas guardadas, suscripciones, conciliación y credenciales. Todos los datos son de ejemplo y las acciones son simuladas. No está conectada a `apps/api`.

### Backend multi-tenant (`apps/api`)

Servicio Hono con Drizzle y SQLite. Expone `/health` y los grupos `/v1/auth`, `/v1/credentials`, `/v1/api-keys`, `/v1/payment-links`, `/v1/transactions`, `/v1/billing`, `/v1/analytics` y `/v1/webhooks`. Las credenciales de Wompi se cifran con AES-256-GCM y se aíslan por `tenant_id`. El proceso se niega a iniciar si faltan los secretos obligatorios.

## Instalación en servidores y plataformas

El modelo de despliegue es independiente por artefacto: no es necesario desplegar todo el monorepo junto. La referencia completa está en [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

| Artefacto         | Resultado del build       | Destino típico                                      | Estado persistente            |
| ----------------- | ------------------------- | --------------------------------------------------- | ----------------------------- |
| `packages/*`      | `dist/`                   | npm mediante Changesets                             | No                            |
| `apps/docs`       | `apps/docs/dist` estático | CDN, Nginx, Netlify, Cloudflare Pages, GitHub Pages | No                            |
| `apps/playground` | `.next/`                  | VPS con Node.js, Vercel, Render, Railway, Fly.io    | No                            |
| `apps/cloud`      | `.next/`                  | Igual que playground o exportación estática         | No                            |
| `apps/api`        | `dist/index.js`           | VPS con Node.js, contenedor o PaaS con volumen      | SQLite en volumen persistente |
| `sdks/php`        | Código fuente             | Composer, Packagist o inclusión directa             | No                            |
| `sdks/python`     | Código fuente             | PyPI, `pip install ./sdks/python` o vendor          | No                            |

### Servidor Node.js en VPS

Requisitos: Node.js 22 LTS, pnpm 11.25, Nginx o Caddy como proxy inverso y un gestor de procesos como systemd o pm2.

```bash
# 1. Clonar e instalar
git clone https://github.com/JaimeRiot/wompikit.git /opt/wompikit
cd /opt/wompikit
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install --frozen-lockfile
pnpm build

# 2. Publicar el playground
pnpm --filter @wompikit/playground start   # escucha en :3001

# 3. Publicar el panel de demostración
pnpm --filter @wompikit/cloud start         # escucha en :3003
```

Ejemplo de unidad systemd para el playground:

```ini
[Unit]
Description=WompiKit Playground
After=network.target

[Service]
WorkingDirectory=/opt/wompikit
Environment=NODE_ENV=production
EnvironmentFile=/opt/wompikit/apps/playground/.env
ExecStart=/usr/bin/pnpm --filter @wompikit/playground start
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Ejemplo de proxy inverso con Nginx:

```nginx
server {
    listen 443 ssl;
    server_name playground.ejemplo.com;

    ssl_certificate /etc/letsencrypt/live/playground.ejemplo.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/playground.ejemplo.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

La documentación es estática: basta copiar `apps/docs/dist` al directorio servido por Nginx o publicarlo en un CDN.

```bash
pnpm --filter @wompikit/docs build
# Copiar apps/docs/dist al directorio del servidor web
```

### API en un servidor con volumen persistente

```bash
cd /opt/wompikit
cp apps/api/.env.example apps/api/.env
# Editar apps/api/.env y generar los secretos:
# openssl rand -base64 48   -> JWT_SECRET y PORTAL_SECRET
# openssl rand -hex 32      -> WOMPIKIT_ENCRYPTION_KEY
pnpm --filter @wompikit/api build
pnpm --filter @wompikit/api start
curl http://127.0.0.1:4000/health
```

Antes de exponer la API:

- Configura `DATABASE_PATH` en un disco persistente y programa copias de seguridad del archivo SQLite.
- Define `CORS_ALLOWED_ORIGINS` con los orígenes exactos que consumirán la API.
- Coloca la API detrás de TLS y un proxy inverso; ajusta `TRUSTED_PROXY_HOPS` solo si el proxy es el único acceso al proceso.
- Mantén una sola instancia escribiendo sobre el mismo archivo SQLite. Para escalar horizontalmente hay que cambiar el almacenamiento.
- Revisa manualmente `apps/api/migrations/0001_wompi_credentials_unique_tenant_region.sql` antes de aplicarlo en una base existente.

### Plataformas gestionadas

- **Documentación:** cualquier hosting estático o CDN que sirva `apps/docs/dist`.
- **Playground y panel:** plataformas con soporte para Next.js y funciones de servidor (Vercel, Netlify, Render, Railway o similares). El playground necesita runtime Node para sus rutas `/api/*`; el panel puede exportarse como estático si añades `output: "export"` a su configuración de Next.
- **API:** cualquier plataforma que ejecute un proceso Node y monte un volumen persistente. El repositorio no incluye Dockerfile; en un contenedor se compila con `pnpm build` y se inicia con `node apps/api/dist/index.js`.
- **Librerías npm:** se publican con Changesets (`pnpm changeset`, `pnpm version-packages`, `pnpm release`). El workflow `.github/workflows/release.yml` requiere el secreto `NPM_TOKEN` en GitHub.
- **SDKs PHP y Python:** se distribuyen como paquetes de librería. Aún no están publicados en Packagist ni en PyPI; hasta el primer release se instalan desde el repositorio.

## Integración en PHP y WordPress

El SDK de PHP está pensado para backends y sitios PHP 8.1 o superior, incluidos sitios WordPress con un plugin propio. No existe un plugin oficial de WompiKit para WordPress; la integración se hace con un plugin personalizado o un tema propio.

### Instalar el SDK en un proyecto PHP

```bash
# Mientras no esté publicado en Packagist
composer config repositories.wompikit path ../wompikit/sdks/php
composer require wompikit/wompikit:@dev
```

### Plugin de WordPress para enlaces de pago y webhooks

1. Crea la carpeta `wp-content/plugins/wompikit-pagos/`.
2. Añade un `composer.json` con el repositorio de tipo `path` hacia `sdks/php` y ejecuta `composer install` dentro del plugin. Si el servidor no permite Composer, copia `sdks/php/src` y registra un autoloader PSR-4 propio para el prefijo `WompiKit\`.
3. Define las credenciales en `wp-config.php`, fuera de la base de datos y del control de versiones:

```php
// wp-config.php
define("WOMPI_CLIENT_ID", getenv("WOMPI_CLIENT_ID"));
define("WOMPI_CLIENT_SECRET", getenv("WOMPI_CLIENT_SECRET"));
define("WOMPI_WEBHOOK_SECRET", getenv("WOMPI_WEBHOOK_SECRET"));
```

4. Registra una ruta REST para recibir la confirmación de Wompi y verificar la firma con el SDK:

```php
<?php
/**
 * Plugin Name: WompiKit Pagos
 */

require_once __DIR__ . "/vendor/autoload.php";

use WompiKit\Webhooks\WebhookVerifier;

add_action("rest_api_init", function () {
    register_rest_route("wompikit/v1", "/webhook", [
        "methods" => "POST",
        "permission_callback" => "__return_true",
        "callback" => function (\WP_REST_Request $request) {
            $payload = $request->get_body();
            $signature = $request->get_header("wompi_hash") ?: ($_SERVER["HTTP_WOMPI_HASH"] ?? "");

            try {
                $event = WebhookVerifier::verify($payload, $signature, WOMPI_WEBHOOK_SECRET);

                if (($event["Evento"] ?? "") === "TransaccionExitosa") {
                    // Actualiza el pedido con $event["IdTransaccion"] y $event["Monto"]
                }

                return new \WP_REST_Response(["received" => true], 200);
            } catch (\Throwable $e) {
                return new \WP_REST_Response(["error" => "Firma inválida"], 401);
            }
        },
    ]);
});
```

5. Configura en el panel de Wompi la URL del webhook:

```text
https://tu-sitio.com/wp-json/wompikit/v1/webhook
```

6. Para generar un enlace de pago desde un formulario o una acción administrativa, usa `WompiClient` en el servidor y redirige al comprador a `$link["urlEnlace"]`. No expongas `secretKey` en el HTML ni en JavaScript del navegador.

El SDK de PHP cubre enlaces de pago, consulta de transacciones, peticiones genéricas y verificación de webhooks. No implementa tokenización, pagos recurrentes ni 3D Secure; para esas funciones se usa `@wompikit/core` en un servicio Node.js o la API REST de Wompi directamente. El servidor de WordPress debe usar PHP 8.1 o superior.

## Variables de entorno

| Variable                      | Dónde se usa              | Obligatoria              | Descripción                                    |
| ----------------------------- | ------------------------- | ------------------------ | ---------------------------------------------- |
| `WOMPI_CLIENT_ID`             | SDKs, playground, API     | Sí para operar con Wompi | Client ID del aplicativo                       |
| `WOMPI_CLIENT_SECRET`         | SDKs, playground, API     | Sí para operar con Wompi | Client Secret; solo en servidor                |
| `WOMPI_WEBHOOK_SECRET`        | Webhooks, playground, CLI | Recomendada              | Secreto para validar `wompi_hash`              |
| `NEXT_PUBLIC_DOCS_URL`        | Playground                | No                       | URL del enlace a documentación                 |
| `PORT`                        | API                       | No                       | Puerto HTTP; por defecto `4000`                |
| `DATABASE_PATH`               | API                       | No                       | Archivo SQLite; por defecto `:memory:`         |
| `JWT_SECRET`                  | API                       | Sí                       | Firma de sesiones JWT, mínimo 32 caracteres    |
| `WOMPIKIT_ENCRYPTION_KEY`     | API                       | Sí                       | Clave AES-256-GCM en hex de 64 o base64 de 44  |
| `PORTAL_SECRET`               | API                       | Sí                       | Firma de sesiones del portal de clientes       |
| `CORS_ALLOWED_ORIGINS`        | API                       | Producción               | Orígenes permitidos separados por comas        |
| `PORTAL_RETURN_URL_ALLOWLIST` | API                       | No                       | Dominios permitidos para retorno del portal    |
| `TRUSTED_PROXY_HOPS`          | API                       | No                       | Número de proxies confiables delante de la API |

Las plantillas están en [`apps/api/.env.example`](apps/api/.env.example) y [`apps/playground/.env.example`](apps/playground/.env.example).

## Límites conocidos

- **Solo El Salvador.** `api.wompi.gt` e `api.wompi.pa` no tienen hosts operativos de esta API. El SDK lanza `WOMPIKIT_CONFIG_INVALID` al seleccionar esas regiones.
- **Sin sandbox separado.** El modo desarrollo se activa por negocio en el panel de Wompi; las transacciones de prueba no aparecen en los reportes del panel.
- **Webhooks solo de transacciones exitosas.** Wompi no notifica pagos declinados, pendientes, reembolsos, disputas ni eventos de suscripción. Reconcilia siempre con `GET /TransaccionCompra/{id}`.
- **Sin cobro recurrente desatendido.** Cada cobro con tarjeta tokenizada requiere CVV. Para suscripciones se usa `EnlacePagoRecurrente` con afiliación del comprador.
- **Sin API de reembolsos, disputas ni liquidaciones.** Esas operaciones se gestionan desde el panel de Wompi.
- **`Idempotency-Key` no se procesa en Wompi.** El SDK envía la cabecera, pero la pasarela no deduplica escrituras; usa `idExterno` y consulta antes de reintentar.
- **Paridad parcial en PHP y Python.** Consulta la cobertura de cada SDK en [`sdks/php/README.md`](sdks/php/README.md) y [`sdks/python/README.md`](sdks/python/README.md).
- **`apps/cloud` no está conectado a `apps/api`.** Es una demostración visual con datos de ejemplo.
- **La documentación carga Archivo desde Google Fonts.** Si el sitio debe funcionar sin recursos externos, aloja la fuente localmente.

La lista completa y verificada está en [Limitaciones de la API de Wompi SV](apps/docs/src/content/docs/es/guides/limitations.md).

## Contribución

Las contribuciones son bienvenidas. Antes de abrir un pull request:

1. Lee [`CONTRIBUTING.md`](CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) y [`SECURITY.md`](SECURITY.md).
2. Crea una rama desde `main` con un nombre descriptivo.
3. Instala dependencias con `pnpm install` y compila con `pnpm build`.
4. Mantén los cambios acotados al problema o a la funcionalidad descrita.
5. Ejecuta las verificaciones locales:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

6. Si modificas un paquete publicable, agrega un changeset:

```bash
pnpm changeset
```

7. Si modificas los SDKs alternativos:

```bash
# PHP
cd sdks/php && vendor/bin/phpunit --no-coverage

# Python
cd sdks/python && python3 -m unittest discover -s tests -v
```

Convenciones del repositorio:

- Commits con [Conventional Commits](https://www.conventionalcommits.org/): `feat`, `fix`, `docs`, `chore`, `test`, `refactor`.
- Formato y lint con Biome (`pnpm lint:fix` corrige formato).
- Los paquetes del workspace se resuelven por `dist/`; después de modificar `packages/*/src`, compila el paquete con `pnpm --filter <paquete> build`.
- La documentación mantiene versiones en español e inglés en `apps/docs/src/content/docs/`.
- No incluyas credenciales, archivos `.env` ni secretos en capturas, pruebas o commits.
- Los reportes de seguridad se envían según [`SECURITY.md`](SECURITY.md), no mediante issues públicas.

## Licencia

Distribuido bajo la licencia [MIT](LICENSE). Puedes usar, modificar, distribuir y sublicenciar el código con la atribución correspondiente.

WompiKit es un proyecto independiente y comunitario. No está afiliado, patrocinado ni respaldado por Wompi ni por Bancolombia. Los nombres y marcas de terceros se utilizan únicamente para identificar la compatibilidad del proyecto.

---

## English overview

WompiKit is a community, MIT-licensed toolkit for integrating **Wompi El Salvador** payments. It is not an official Wompi SDK.

- **Modular monorepo.** Independent npm libraries for the HTTP client, webhook verification, React components, checkout, billing, analytics, fraud rules, electronic invoices and WhatsApp notifications; two community SDKs for PHP and Python; and four applications (docs, playground, demo dashboard and multi-tenant API).
- **Install only what you need.** Packages are not published on npm yet. From a clone of this repository run `pnpm install && pnpm build`, then generate a linked project with `node packages/create-wompikit/dist/index.js my-store --template nextjs-app --local`. Once published, `pnpm add @wompikit/core @wompikit/types @wompikit/webhooks` covers a backend integration; `@wompikit/react` and `@wompikit/checkout` add the UI layer. Each package ships with its own tests and documentation.
- **Quick start.** Node.js `^22.12.0`, `^24.0.0` or `>=26.0.0`; pnpm `11.25.0`. Follow the "Empieza aquí" steps above or the bilingual docs in [`apps/docs/src/content/docs/`](apps/docs/src/content/docs/). Deployment details live in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
- **Independent deployment.** npm packages are published with Changesets; docs is a static Astro site; playground and demo dashboard are Next.js apps; the API is a Node service with a persistent SQLite volume. Nothing requires deploying the whole monorepo together.
- **Documentation.** Bilingual guides live in [`apps/docs/src/content/docs/`](apps/docs/src/content/docs/) and deployment details in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

Licensed under [MIT](LICENSE).
