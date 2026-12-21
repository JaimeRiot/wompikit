# WompiKit

**Todo lo necesario para cobrar con Wompi en El Salvador, en un solo lugar.**

[![CI](https://github.com/JaimeRiot/wompikit/actions/workflows/ci.yml/badge.svg)](https://github.com/JaimeRiot/wompikit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@wompikit/core?label=npm)](https://www.npmjs.com/package/@wompikit/core)
[![MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)
[![Node](https://img.shields.io/badge/Node-22.12%2B-339933)](https://nodejs.org/)

[Empieza aquí](#empieza-aquí) · [Qué incluye](#qué-incluye) · [Límites](#límites-importantes) · [Documentación](#documentación)

> **Proyecto comunitario.** No es un SDK oficial de Wompi ni de Bancolombia. Licencia MIT.
> **Cobertura:** solo El Salvador. Guatemala y Panamá aún no tienen API operativa.

## Qué es

Wompi ofrece una API para cobrar, pero no entrega librerías mantenidas ni pantallas listas para usar. WompiKit reúne esas piezas para que no tengas que resolver lo mismo en cada proyecto.

Con WompiKit puedes:

- Crear enlaces de pago y cobros con tarjeta.
- Confirmar pagos con notificaciones seguras.
- Mostrar un checkout con carrito, cupones y envío.
- Gestionar suscripciones, métricas, fraude y facturas electrónicas.
- Revisar tu configuración desde la terminal.

Instala solo los paquetes que necesitas. No tienes que adoptar todo el proyecto.

## Empieza aquí

### Requisitos

- Node.js **22.12 LTS, 24 o 26+**.
- pnpm **11.25** (recomendado; también funciona npm).
- Credenciales de un comercio de Wompi El Salvador.

### 1. Crea un proyecto

```bash
npx create-wompikit@latest mi-tienda --template nextjs-app
cd mi-tienda
pnpm install
pnpm run dev
```

El generador también ofrece plantillas para `express-api` y `node-script`.

### 2. Añade tus credenciales

Crea un archivo `.env` en la raíz del proyecto:

```ini
WOMPI_CLIENT_ID="tu_client_id"
WOMPI_CLIENT_SECRET="tu_api_secret"
WOMPI_WEBHOOK_SECRET="tu_api_secret"
```

Estos valores deben quedarse en el servidor. Nunca los pongas en el navegador ni en el control de versiones. La región se define en el código: `new WompiClient({ region: "sv" })`.

### 3. Comprueba que todo funciona

```bash
pnpm exec wompikit doctor
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks
```

`doctor` revisa credenciales, conexión y hora del servidor. El segundo comando envía una notificación de prueba firmada a tu proyecto local.

## Cómo funciona un cobro

1. Tu servidor crea un enlace de pago con WompiKit.
2. Compartes ese enlace con el comprador.
3. El comprador paga en Wompi.
4. Wompi avisa a tu servidor; WompiKit verifica el aviso y tú actualizas el pedido.

Para cobros con tarjeta desde el servidor, se tokeniza la tarjeta y se crea la transacción. El resultado se confirma consultando la transacción o esperando el aviso. Cada cobro con tarjeta guardada requiere el CVV del comprador.

## Qué incluye

| Paquete                 | Para qué sirve                                                   |
| ----------------------- | ---------------------------------------------------------------- |
| `@wompikit/core`        | Hablar con Wompi: pagos, tokens, consultas y reintentos seguros. |
| `@wompikit/types`       | Definiciones listas para usar de las respuestas de Wompi.        |
| `@wompikit/webhooks`    | Verificar que un aviso de pago viene realmente de Wompi.         |
| `@wompikit/react`       | Formulario de tarjeta, 3D Secure y estados de pago.              |
| `@wompikit/checkout`    | Carrito, cupones, envío, impuestos y confirmación.               |
| `@wompikit/billing`     | Planes, suscripciones y facturas.                                |
| `@wompikit/analytics`   | Ingresos, cohortes y conciliación.                               |
| `@wompikit/fraud-rules` | Reglas y listas para evaluar riesgo.                             |
| `@wompikit/whatsapp`    | Enviar recibos y plantillas por WhatsApp Business.               |
| `@wompikit/dte`         | Armar y validar facturas electrónicas de El Salvador.            |
| `@wompikit/cli`         | Diagnóstico, avisos de prueba y escucha local de webhooks.       |
| `create-wompikit`       | Generar proyectos Next.js, Express o Node.                       |

Instalación general: `pnpm add @wompikit/<paquete>`. Para la herramienta de terminal: `pnpm add -D @wompikit/cli`.

También hay SDK comunitarios para [PHP](sdks/php/README.md) (PHP 8.1+) y [Python](sdks/python/README.md) (Python 3.9+). Aún no están en Packagist ni en PyPI: se instalan desde este repositorio. Cubren enlaces de pago, consultas y webhooks, pero no tokenización, 3D Secure ni cobros recurrentes.

## Ejemplos rápidos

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
  monto: 25.5, // dólares, no centavos
  identificadorEnlaceComercio: "ORD-2026-0001",
  configuracion: { urlRedirect: "https://tienda.ejemplo.com/gracias" },
});

console.log(enlace.urlEnlace);
```

### Confirmar un pago

```typescript
import { parseWebhook, verifyWebhookSignature } from "@wompikit/webhooks";

const payload = verifyWebhookSignature({
  payload: rawBody, // cuerpo original, sin convertir
  signature: request.headers.get("wompi_hash") ?? "",
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
  tolerance: 300,
});

const evento = parseWebhook(payload);

if (evento.type === "transaction.approved") {
  console.log(evento.data.IdTransaccion, evento.data.Monto);
}
```

### Factura electrónica

`@wompikit/dte` construye el documento, calcula impuestos y valida su contenido. **No firma ni envía nada a Hacienda**: esa parte depende de tu proceso fiscal.

Más ejemplos en la [guía de instalación](apps/docs/src/content/docs/es/getting-started/installation.md) y en la [guía de tokenización](apps/docs/src/content/docs/es/guides/tokenization.md).

## Límites importantes

- **Solo El Salvador.** Las regiones de Guatemala y Panamá se rechazan al iniciar.
- **No hay sandbox separado.** El modo prueba se activa por comercio en el panel de Wompi; esas ventas no aparecen en los reportes.
- **Los avisos llegan solo para pagos aprobados.** No avisan de pagos rechazados, pendientes, reembolsos ni disputas. Consulta siempre la transacción antes de marcar un pedido como pagado.
- **Sin cobro recurrente desatendido.** Cada cobro con tarjeta guardada necesita el CVV. Para suscripciones usa un enlace recurrente con afiliación del comprador.
- **Reembolsos, disputas y liquidaciones** se gestionan en el panel de Wompi, no por API.
- **Los reintentos no son automáticos en Wompi.** Si vuelves a enviar un cobro, comprueba primero si ya se creó para no duplicarlo.
- **DTE no firma ni transmite.** Solo genera y valida el documento.
- **PHP y Python tienen cobertura parcial.** Revisa sus README antes de elegirlos.
- **El panel de demostración usa datos de ejemplo.** No está conectado a un backend real.
- **El sitio de documentación aún no está publicado.** Por ahora la documentación vive en este repositorio.

Lista completa y verificada: [limitaciones de la API](apps/docs/src/content/docs/es/guides/limitations.md).

## Credenciales seguras

- Guarda las claves solo en el servidor y en variables de entorno.
- No subas archivos `.env` ni capturas con claves reales.
- Verifica siempre la firma `wompi_hash` del cuerpo original antes de aceptar un aviso.
- Si encuentras una vulnerabilidad, sigue [SECURITY.md](SECURITY.md) en lugar de abrir un issue público.

## WordPress

El SDK de PHP permite crear enlaces de pago y recibir avisos en un plugin de WordPress:

1. Instala el SDK de PHP desde `sdks/php` dentro del plugin.
2. Define las credenciales en `wp-config.php`, fuera de la base de datos.
3. Registra una ruta REST, por ejemplo `https://tu-sitio.com/wp-json/wompikit/v1/webhook`.
4. Verifica la firma con `WebhookVerifier` antes de actualizar el pedido.
5. Nunca expongas la clave secreta en HTML ni JavaScript.

Requiere PHP 8.1 o superior. Para tokenización, 3D Secure o pagos recurrentes, usa el SDK de TypeScript en un servicio aparte.

## Documentación

- [Guía de inicio](apps/docs/src/content/docs/es/index.mdx)
- [Instalación](apps/docs/src/content/docs/es/getting-started/installation.md)
- [Inicio rápido](apps/docs/src/content/docs/es/getting-started/quickstart.md)
- [Límites de la API](apps/docs/src/content/docs/es/guides/limitations.md)
- [Despliegue](docs/DEPLOYMENT.md)
- [Contribución](CONTRIBUTING.md) · [Código de conducta](CODE_OF_CONDUCT.md) · [Seguridad](SECURITY.md)

## Licencia

MIT. Puedes usar, modificar y distribuir el código con la atribución correspondiente. Consulta [LICENSE](LICENSE).

WompiKit es independiente: no está afiliado ni respaldado por Wompi ni por Bancolombia.

---

## English overview

WompiKit is a free, MIT-licensed toolkit for integrating **Wompi El Salvador** payments. It is not an official Wompi SDK.

- Install only what you need: `pnpm add @wompikit/core @wompikit/types @wompikit/webhooks`.
- Start a new project with `npx create-wompikit@latest my-store --template nextjs-app`.
- Covers payment links, card payments, webhook verification, checkout UI, subscriptions, analytics, fraud rules, electronic invoices and WhatsApp receipts.
- Community SDKs for PHP and Python are available from this repository.
- El Salvador only. See the [limitations](apps/docs/src/content/docs/en/guides/limitations.md) before going live.
