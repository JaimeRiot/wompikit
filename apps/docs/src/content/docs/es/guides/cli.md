---

title: CLI y create-wompikit
description: Genera proyectos con create-wompikit y usa la CLI para diagnosticar credenciales y probar webhooks en local.
---

WompiKit separa la generación de proyectos (`create-wompikit`) de las herramientas de desarrollo (`wompikit`). Esta guía muestra cómo usar ambas desde un clon del repositorio.

:::note
Los paquetes ya están publicados en npm. Instala la CLI con `pnpm add -D @wompikit/cli` y ejecútala con `pnpm exec wompikit`, o úsala sin instalar con `npx wompikit@latest`. Las instrucciones de esta guía corresponden al desarrollo dentro del monorepo.
:::

## Preparar el monorepo

```bash
git clone https://github.com/JaimeRiot/wompikit.git
cd wompikit
pnpm install
pnpm build
```

`pnpm build` compila los paquetes a `dist/`. Las herramientas de línea de comandos y los enlaces locales los consumen desde ahí.

## Crear un proyecto con create-wompikit

```bash
node packages/create-wompikit/dist/index.js mi-tienda --template nextjs-app --local
cd mi-tienda
pnpm install
pnpm run dev
```

La opción `--local` enlaza `@wompikit/core`, `@wompikit/types`, `@wompikit/webhooks` y `@wompikit/cli` con `link:` a este checkout del monorepo, y escribe un `pnpm-workspace.yaml` con `overrides` para que esos paquetes resuelvan sus dependencias internas. Requiere `pnpm` y haber ejecutado `pnpm build` en la raíz; no funciona con `--pm npm` ni con `--pm yarn`. Si cambias el código del monorepo, vuelve a ejecutar `pnpm build`: los enlaces apuntan al mismo directorio y no hace falta reinstalar.

Con los paquetes publicados en npm, omite `--local` y usa `npx create-wompikit@latest mi-tienda` o `pnpm create wompikit`.

### Plantillas

| Plantilla     | Qué incluye                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `nextjs-app`  | Next.js App Router con la ruta `POST /api/webhooks` que valida la firma y parsea el evento. Next.js carga `.env` automáticamente. |
| `express-api` | Servidor Express con `GET /health`, `GET /account` y `POST /webhooks/wompi`. Los scripts usan `node --env-file=.env`.             |
| `node-script` | Script de TypeScript que crea un enlace de pago. Los scripts usan `node --env-file=.env`.                                         |

Cada proyecto generado incluye `.env` y `.env.example` con valores de ejemplo, `.gitignore` y un `README.md` con los pasos siguientes. Con los valores de ejemplo puedes probar los webhooks sin credenciales reales de Wompi.

### Probar el webhook del proyecto generado

En otra terminal, dentro del proyecto:

```bash
pnpm exec wompikit test webhook --target http://localhost:3000/api/webhooks --secret tu_webhook_secret_aqui
```

Para la plantilla `express-api`, el destino es `http://localhost:3000/webhooks/wompi`. Si Next.js muestra otro puerto porque el `3000` está ocupado, usa el que aparezca en la consola.

## La CLI wompikit

Según el contexto, invoca la CLI de una de estas formas:

```bash
# Desde un clon del monorepo
node packages/cli/dist/index.js <comando>

# Dentro de un proyecto generado con --local
pnpm exec wompikit <comando>

# Cuando el paquete esté publicado
npx wompikit <comando>
```

La CLI lee automáticamente el archivo `.env` del directorio actual. Las variables ya definidas en el entorno tienen prioridad sobre el archivo.

### `doctor`

```bash
pnpm exec wompikit doctor
```

Comprueba que `WOMPI_CLIENT_ID`, `WOMPI_CLIENT_SECRET` y `WOMPI_WEBHOOK_SECRET` estén definidos, pide un token OAuth a `id.wompi.sv` para verificar que las credenciales son válidas, revisa la conectividad con `id.wompi.sv` y `api.wompi.sv`, y mide el desfase del reloj local. Si faltan credenciales o el token es rechazado, lo indica y marca la configuración como pendiente. Nunca imprime los secretos.

### `listen`

```bash
pnpm exec wompikit listen --port 4242 --forward-to http://localhost:3000/api/webhooks
```

Levanta un receptor HTTP en `127.0.0.1:4242` (solo loopback) y reenvía cada webhook válido a la URL indicada. Si pasas `--secret` o defines `WOMPI_WEBHOOK_SECRET` en el entorno o en `.env`, rechaza con `400` las solicitudes sin `wompi_hash` o con firma inválida; sin secreto, acepta cualquier POST para depuración local. Para recibir eventos reales de Wompi expón el puerto con un túnel (por ejemplo ngrok). `Monto` se muestra en USD.

### `test webhook`

```bash
pnpm exec wompikit test webhook \
  --target http://localhost:3000/api/webhooks \
  --type transaction.approved
```

Envía un evento simulado firmado con HMAC-SHA256. El destino es obligatorio. El secreto se toma de `--secret`, de `WOMPI_WEBHOOK_SECRET` o del `.env` del directorio actual; si no hay ninguno, el comando falla con un mensaje claro en vez de firmar con una clave de demostración. Tipos admitidos: `transaction.approved` (por defecto), `transaction.declined` y cualquier valor que empiece por `recurring.` (por ejemplo `recurring.subscription_charged`).

### `replay`

```bash
pnpm exec wompikit replay tx_123 --target http://localhost:3000/api/webhooks
pnpm exec wompikit replay ./evento.json --target http://localhost:3000/api/webhooks
```

Reenvía un evento guardado en un archivo JSON o genera un evento simulado a partir del identificador. Usa el mismo criterio de secreto que `test webhook`.

### `docs`

Imprime la URL de la documentación. No abre el navegador.
