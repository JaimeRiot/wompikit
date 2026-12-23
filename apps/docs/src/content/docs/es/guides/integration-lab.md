---

title: Integration Lab SV (experimental)
description: Emulador local con estado de Wompi El Salvador para pruebas deterministas sin credenciales reales.
---

:::caution[Experimental y solo simulación]
Integration Lab SV es un módulo experimental **privado** dentro del monorepo WompiKit; todavía no se publica en npm. Nunca contacta con Wompi, no mueve dinero real, rechaza credenciales reales y no actúa como proxy de producción. Se inspira en la experiencia de desarrollo local de LocalStack, pero no es una extensión ni un producto de LocalStack, y tampoco está afiliado a Wompi.
:::

Integration Lab SV levanta un Wompi El Salvador de prueba en local: dos servidores HTTP (REST y OAuth) con estado, IDs y sellos de tiempo deterministas, webhooks firmados de prueba y escenarios de fallo controlables. Sirve para ejecutar flujos difíciles de reproducir en CI sin cuenta comercial y sin conexión a internet.

## Inicio rápido

Desde un clon del monorepo:

```bash
pnpm install
pnpm --filter @wompikit/integration-lab build

# REST en 127.0.0.1:4010 y OAuth en 127.0.0.1:4011
node packages/integration-lab/dist/cli.js start
```

La CLI imprime las URLs, las credenciales de demostración (`demo_client_id` / `demo_secret`), el secreto falso de webhooks y un fragmento listo para `WompiClient`.

Con Docker Compose:

```bash
cd packages/integration-lab
docker compose up --build
```

Los puertos se publican solo en `127.0.0.1`. El contenedor fija un token de administración de demostración (`LAB_ADMIN_TOKEN`); envíalo en la cabecera `x-lab-admin-token` para las rutas `/_lab/*` que no sean `/_lab/health` ni el checkout simulado.

## Apuntar el SDK al laboratorio

El cliente ya permite configurar ambos endpoints; no hace falta modificar el SDK:

```ts
import { WompiClient } from "@wompikit/core";

const client = new WompiClient({
  clientId: "demo_client_id",
  clientSecret: "demo_secret",
  region: "sv",
  apiBaseUrl: "http://127.0.0.1:4010",
  authBaseUrl: "http://127.0.0.1:4011",
});
```

Cualquier par de credenciales distinto de las credenciales de demostración recibe `401 invalid_client`; el mensaje indica que las credenciales reales se rechazan y nunca se reenvían.

## Flujo enlace → pago simulado → webhook → consulta

```ts
const link = await client.paymentLinks.create({
  nombreProducto: "Producto de ejemplo",
  monto: 2.5,
  identificadorEnlaceComercio: "ORD-LAB-0001",
});

// El checkout local está marcado como «SIMULACIÓN — NO ES UN PAGO REAL».
const linkDetails = await client.paymentLinks.get(String(link.idEnlace));
console.log(linkDetails.urlEnlace);
```

El pago simulado se aprueba o rechaza desde `POST /_lab/checkout/{id}/pay` (formulario HTML o JSON con `result: "approved" | "declined"`). Las transacciones aprobadas con un destino configurado envían un webhook firmado con `wompi_hash` (HMAC-SHA256 sobre el cuerpo crudo). El receptor puede verificarlo con `verifyLabWebhook` o con `verifyWebhookSignature` de `@wompikit/webhooks`.

Los importes se almacenan internamente en centavos y se serializan en dólares: `$2.50` se representa como `2.5`, nunca como `250`.

## Endpoints emulados y fidelidad

Cada endpoint declara su nivel de fidelidad en `LAB_ENDPOINTS` (versión de contrato `1.0.0`, verificada el 22-12-2026):

| Método | Ruta                      | Fidelidad     | Notas                                                              |
| ------ | ------------------------- | ------------- | ------------------------------------------------------------------ |
| `POST` | `/connect/token`          | `synthetic`   | OAuth2 `client_credentials` solo con credenciales de demostración. |
| `POST` | `/EnlacePago`             | `spec-based`  | Acepta `CrearEnlaceDto`; monto en USD; devuelve URLs locales.      |
| `GET`  | `/EnlacePago/{id}`        | `spec-based`  | Estado almacenado, monto en USD y transacciones; 404 si no existe. |
| `GET`  | `/EnlacePago`             | `approximate` | Listado paginado con filtros `Ids`, `Activo` y `Nombre`.           |
| `POST` | `/TransaccionCompra`      | `spec-based`  | Campos de tarjeta aceptados pero nunca almacenados ni registrados. |
| `GET`  | `/TransaccionCompra/{id}` | `spec-based`  | `TransactionDetail` con `resultadoTransaccion` y `esAprobada`.     |
| `GET`  | `/TransaccionCompra`      | `approximate` | Listado paginado con filtros de resultado y correo.                |
| `POST` | `/webhooks` (saliente)    | `synthetic`   | Webhook firmado; entrega automática solo para pagos aprobados.     |

Todas las respuestas incluyen las cabeceras locales `x-lab-simulation: true` y `x-lab-contract-version`. No se añaden propiedades ajenas al contrato de Wompi en los payloads.

## Escenarios

El escenario se aplica a la siguiente petición que coincida; es de un solo uso salvo `persistent: true` o `remaining` mayor que 1.

```json
{
  "provider": "wompi-sv",
  "scenario": "timeout_after_commit",
  "when": { "method": "POST", "path": "/TransaccionCompra" },
  "params": { "delayMs": 31000 },
  "seed": 42
}
```

| Escenario               | Efecto                                                                           |
| ----------------------- | -------------------------------------------------------------------------------- |
| `approved`              | Aprueba la siguiente transacción y dispara un webhook firmado si hay destino.    |
| `declined`              | Rechaza la siguiente transacción; no emite webhook automático de aprobación.     |
| `auth_401`              | El siguiente request OAuth falla con `401 invalid_client`.                       |
| `validation_400`        | La siguiente petición que coincida falla con HTTP 400.                           |
| `provider_500`          | La siguiente petición que coincida falla con HTTP 500.                           |
| `rate_limit_429`        | La siguiente petición que coincida falla con HTTP 429 y `Retry-After`.           |
| `timeout_before_commit` | Espera `delayMs` (31 s por defecto) y responde 504 sin confirmar estado.         |
| `timeout_after_commit`  | Confirma la operación y luego espera `delayMs` para que el cliente agote tiempo. |
| `duplicate_webhook`     | Entrega el mismo webhook firmado dos veces.                                      |
| `delayed_webhook`       | Entrega el webhook después de `delayMs`.                                         |
| `invalid_signature`     | Entrega un webhook firmado con un secreto inválido.                              |
| `lost_webhook`          | Registra la entrega como `dropped` y no envía nada.                              |
| `out_of_order_webhook`  | Entrega primero la aprobación firmada y después un evento sintético `Pendiente`. |

Para simular demora o expiración de tokens, apunta el escenario `approved` a `/connect/token` con `params.delayMs` y `params.expiresIn`.

## Webhooks y seguridad

- Firma: `wompi_hash` = HMAC-SHA256 hexadecimal sobre el cuerpo JSON crudo con el secreto falso del laboratorio (`lab_webhook_secret_demo` por defecto).
- Cabeceras: todas las entregas llevan `x-lab-simulation: true`; los eventos sintéticos (rechazo, pendiente o entrega manual desde la API administrativa) añaden `x-lab-synthetic-event: true`.
- Separación explícita: solo los pagos aprobados generan webhooks automáticos. Las notificaciones de rechazo o pendiente son herramientas sintéticas y no se presentan como comportamiento real de Wompi.
- Destinos permitidos: solo loopback o hosts incluidos en `allowedWebhookHosts` o en la URL configurada. Cualquier otro destino queda `blocked` con `attempts: 0` para evitar SSRF. No se siguen redirecciones y la petición expira a los 5 segundos.
- Redacción: los registros de peticiones ocultan números de tarjeta, CVV, secretos y tokens.

## API administrativa y CLI

| Método | Ruta                              | Función                                      |
| ------ | --------------------------------- | -------------------------------------------- |
| `GET`  | `/_lab/health`                    | Estado, versión de contrato y reloj virtual. |
| `PUT`  | `/_lab/scenario`                  | Preparar el siguiente escenario.             |
| `POST` | `/_lab/reset`                     | Reiniciar estado, semilla y reloj.           |
| `POST` | `/_lab/transactions/{id}/advance` | Ejecutar una transición legal de estado.     |
| `POST` | `/_lab/webhooks/{id}/deliver`     | Entrega sintética explícita o reenvío.       |
| `GET`  | `/_lab/requests`                  | Registro redactado de peticiones.            |
| `GET`  | `/_lab/transactions`              | Estado simulado de transacciones.            |
| `GET`  | `/_lab/webhooks`                  | Entregas de webhooks y su resultado.         |
| `POST` | `/_lab/clock/advance`             | Avanzar el reloj virtual en milisegundos.    |

```bash
wompikit-lab scenario timeout_after_commit --delay-ms 100
wompikit-lab inspect requests --limit 20
wompikit-lab inspect transactions
wompikit-lab reset --seed 42
```

## Test kit para Vitest

```ts
import { startTestLab } from "@wompikit/integration-lab";

const lab = await startTestLab({ seed: 42 });
lab.setScenario("declined");

// lab.restUrl y lab.authUrl usan puertos efímeros de loopback.
// Inspección directa: lab.getTransactions(), lab.getWebhooks(), lab.getRequests(),
// lab.advanceClock(ms), lab.deliverWebhook(txId), lab.waitForWebhooks({ count: 2 }).
await lab.close();
```

En el repositorio hay ejemplos ejecutables en `packages/integration-lab/examples/`: Vitest con deduplicación de webhook, cliente HTTP con `fetch`, cliente de Python, uso con `WompiClient` y un flujo de GitHub Actions.

## Límites

- Emular no es autorizar: una transacción aprobada en el laboratorio no representa fondos recibidos.
- Solo se implementa El Salvador (`wompi-sv`) y el alcance P0; no hay 3DS ficticio, política de reintentos configurable, verificación de deriva OpenAPI, interfaz web ni exportación de trazas.
- Fuera de alcance: cargos reales, payouts, split payments, autenticación bancaria real, certificación PCI y proxy a producción.
- La persistencia en SQLite es opcional y usa `better-sqlite3`; el modo por defecto es memoria.

Para el detalle de auditoría, decisión de motor, contratos y pruebas, consulta `docs/integration-lab/implementation-log.md` y el README del paquete.
