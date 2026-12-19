---

title: Guía de Contribución
description: Cómo contribuir al proyecto WompiKit, enviar Pull Requests y reportar problemas.
---

¡Gracias por tu interés en hacer de WompiKit la mejor infraestructura de pagos para Centroamérica!

## Flujo de Trabajo

1. **Haz un Fork** del repositorio en GitHub: [https://github.com/JaimeRiot/wompikit](https://github.com/JaimeRiot/wompikit).
2. **Clona tu repositorio**:

   ```bash
   git clone https://github.com/tu-usuario/wompikit.git
   cd wompikit
   ```
3. **Instala dependencias**:

   ```bash
   pnpm install
   ```
4. **Crea una rama descriptiva**:

   ```bash
   git checkout -b feat/mi-mejora
   ```
5. **Asegúrate de pasar los chequeos de calidad**:

   ```bash
   pnpm run lint
   pnpm run typecheck
   pnpm run test
   ```
6. **Agrega un Changeset** si tu cambio afecta paquetes publicados:

   ```bash
   pnpm run changeset
   ```
7. **Envía un Pull Request** explicando tu solución y las pruebas añadidas.

## Proceso de Release

Los releases se publican con [Changesets](https://github.com/changesets/changesets) desde el workflow `Release` (`.github/workflows/release.yml`), que se ejecuta en cada push a `main`:

1. Si hay changesets pendientes, `changesets/action` abre (o actualiza) un PR titulado **`chore(release): version packages`** con el bump de versiones y los changelogs.
2. Al mergear ese PR, el workflow vuelve a correr y ejecuta `changeset publish` para publicar los paquetes en npm.

El workflow ya declara los permisos que necesita (el `GITHUB_TOKEN` por defecto solo tiene lectura):

```yaml
permissions:
  contents: write # escribir la rama de versión
  pull-requests: write # crear y actualizar el PR de versión
```

### Configuración manual en GitHub (una sola vez)

Esto no se puede versionar en el repositorio: un maintainer debe aplicarlo en **Settings → Actions → General**.

1. **Workflow permissions → "Read and write permissions"** (recomendado) y guardar con **Save**. El bloque `permissions:` del YAML ya sobrescribe el default del repositorio para el workflow `Release`, pero si el default sigue en read-only cualquier workflow futuro que no declare permisos heredará ese límite.
2. **Marcar "Allow GitHub Actions to create and approve pull requests"** (obligatorio). Sin este toggle, `changesets/action` falla con `Resource not accessible by integration` (403) al listar o crear el PR de versión, aunque el YAML declare `pull-requests: write`.
3. **Añadir el secret `NPM_TOKEN`** (obligatorio para publicar), en **Settings → Secrets and variables → Actions → New repository secret**: nombre `NPM_TOKEN` y valor un token de npm con permiso de publicación (npm → Access Tokens → Generate New Token; el tipo _Automation_ evita el prompt de OTP en CI). Sin él, `changeset publish` falla con `401 Unauthorized`.

:::caution
Los puntos 2 y 3 no se pueden resolver desde el repositorio: son toggles y secrets de la configuración de GitHub y de npm. Los tres son configuración del repositorio upstream; en un fork no necesitas hacer nada de esto.
:::

### Cómo verificar

1. Haz push a `main` (o mergea cualquier PR que deje un changeset pendiente).
2. Abre **Actions → Release**: el run debe terminar en verde y abrir un PR titulado `chore(release): version packages`.
3. Mergea ese PR: el workflow vuelve a correr y publica las versiones nuevas en npm usando `NPM_TOKEN`.
4. Si el run falla:
   - `Resource not accessible by integration` (403) al listar o crear PRs → falta el punto 2.
   - `401 Unauthorized` al publicar → falta el `NPM_TOKEN` o el token no tiene permiso de publish (punto 3).
