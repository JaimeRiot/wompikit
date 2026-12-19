---

title: Instalación
description: Cómo instalar y configurar WompiKit en tu proyecto de Node.js, Next.js, Express o TypeScript.
---

WompiKit está diseñado como una arquitectura modular donde instalas únicamente los paquetes que necesitas.

## Paquetes principales

| Paquete              | Propósito                                                                                                                  | Tamaño                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `@wompikit/core`     | Cliente HTTP tipado, OAuth2 con single-flight, reintentos automáticos y recursos de Wompi SV.                              | ≈10 kB gzip (≈48 kB sin comprimir)                 |
| `@wompikit/types`    | Definiciones canónicas TypeScript para el OpenAPI público de Wompi (48 llamadas HTTP al API, 50 métodos públicos del SDK). | Tipos + `WompiErrorCode` (≈0.3 kB gzip de runtime) |
| `@wompikit/webhooks` | Validador criptográfico de webhooks y parser de eventos discriminados.                                                     | ≈2 kB gzip (≈6.4 kB sin comprimir)                 |
| `@wompikit/react`    | Formulario de tarjeta, 3D Secure, estados de pago y hooks de React.                                                        | —                                                  |
| `@wompikit/checkout` | Checkout con carrito, cupones, envío, impuestos y confirmación.                                                            | —                                                  |
| `@wompikit/cli`      | CLI de productividad, diagnósticos (`doctor`) y simulación local de eventos.                                               | Herramienta de desarrollo                          |
| `create-wompikit`    | Generador de proyectos con plantillas `nextjs-app`, `express-api` y `node-script`.                                         | CLI de inicio rápido                               |

:::note
Los tamaños están medidos sobre el build ESM de `dist/` (gzip con nivel por defecto) y son aproximados: varían con cada release.
:::

---

## Desde el repositorio (disponible hoy)

Los paquetes todavía no están publicados en npm: `pnpm add @wompikit/core` y `npx create-wompikit` devuelven 404. Hasta el primer release, compila el monorepo y enlaza los paquetes con pnpm:

```bash
git clone https://github.com/JaimeRiot/wompikit.git
cd wompikit
pnpm install
pnpm build
node packages/create-wompikit/dist/index.js mi-tienda --template nextjs-app --local
cd mi-tienda
pnpm install
```

`--local` escribe las dependencias como `link:` hacia `packages/*` y un `pnpm-workspace.yaml` con `overrides` para que resuelvan sus dependencias internas. Requiere pnpm y haber ejecutado `pnpm build`. Consulta [CLI y create-wompikit](/es/guides/cli) para las plantillas y los comandos.

Si ya tienes un proyecto, enlaza los paquetes que uses con `link:` en `package.json` y añade las mismas entradas en `overrides` de `pnpm-workspace.yaml`, igual que hace `create-wompikit --local`:

```yaml
overrides:
  "@wompikit/core": "link:/ruta/a/wompikit/packages/core"
  "@wompikit/types": "link:/ruta/a/wompikit/packages/types"
  "@wompikit/webhooks": "link:/ruta/a/wompikit/packages/webhooks"
```

Añade también `@wompikit/react` y `@wompikit/checkout` si usas la capa de interfaz, y `@wompikit/cli` como dependencia de desarrollo.

---

## Cuando los paquetes estén publicados en npm

```bash
# Con pnpm (recomendado)
pnpm add @wompikit/core @wompikit/types @wompikit/webhooks
pnpm add -D @wompikit/cli

# Con npm
npm install @wompikit/core @wompikit/types @wompikit/webhooks
npm install --save-dev @wompikit/cli
```

Para la interfaz añade `@wompikit/react` y `@wompikit/checkout`. El generador de proyectos será `npx create-wompikit mi-tienda` o `pnpm create wompikit`.

---

## Requisitos de entorno

- **Node.js**: `^22.12.0`, `^24.0.0` o `>=26.0.0` (el mismo rango que declara el monorepo en `engines`). Recomendado Node.js 22 LTS.
- **pnpm**: `11.25.0` (`corepack enable && corepack prepare pnpm@11.25.0 --activate`) para el monorepo y para `--local`.
- **TypeScript**: versión 5.0 o superior recomendada para soporte de unión discriminada estricta.

---

## Variables de entorno

Crea un archivo `.env` en la raíz de tu proyecto con las credenciales obtenidas en el portal de comercios de Wompi El Salvador ([https://wompi.sv](https://wompi.sv)):

```ini
# Credenciales de API Wompi El Salvador (APP ID y API Secret del aplicativo)
WOMPI_CLIENT_ID="tu_app_id_aqui"
WOMPI_CLIENT_SECRET="tu_api_secret_aqui"

# Llave para validar la firma de los webhooks (usa el mismo API Secret)
WOMPI_WEBHOOK_SECRET="tu_api_secret_aqui"
```

La región se indica en el código con `new WompiClient({ region: "sv" })`; el SDK no lee `WOMPI_REGION` de `.env`. Las plantillas generadas incluyen esa variable porque su código de ejemplo la lee y la pasa al cliente.

:::tip
En un proyecto generado con `create-wompikit`, ejecuta `pnpm exec wompikit doctor` para leer el `.env`, verificar que las credenciales son válidas pidiendo un token OAuth y revisar la conectividad y el reloj. Las plantillas Express y Node cargan `.env` con `node --env-file=.env`; Next.js lo hace automáticamente.
:::
