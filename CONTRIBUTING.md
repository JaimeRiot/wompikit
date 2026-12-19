# Guía de Contribución — WompiKit

¡Gracias por tu interés en contribuir a **WompiKit**! Este documento describe los estándares técnicos, el flujo de trabajo y las expectativas para colaborar en el proyecto.

---

## 1. Convenciones de Código y Estilo

- **TypeScript Estricto:** Todo el código debe compilar con `strict: true`, `noUncheckedIndexedAccess: true` y `exactOptionalPropertyTypes: true`. No se permite el uso de `any`, `@ts-ignore` o `@ts-expect-error` sin justificación explícita documentada en código.
- **Biome:** Utilizamos [Biome](https://biomejs.dev/) para formateo y análisis estático de código.

  ```bash
  pnpm lint
  pnpm format
  ```
- **Límites de Complejidad:**
  - Máximo 50 líneas por función.
  - Máximo 400 líneas por archivo.
  - Máximo 4 niveles de anidación.
  - Máximo 5 parámetros por función (usar objetos tipados para más).
- **Idioma:**
  - Código, nombres de variables, tipos, comentarios técnicos y mensajes de commit en **inglés**.
  - Documentación para usuarios finales en `apps/docs`: **bilingüe** (español prioritario, inglés secundario).
  - Mensajes de error en `WompiError`: mensaje técnico en inglés con campo `messageLocalized` en español.

---

## 2. Convención de Commits (Conventional Commits)

Seguimos estrictamente la especificación [Conventional Commits v1.0.0](https://www.conventionalcommits.org/):

```
<tipo>(<alcance opcional>): <descripción corta en imperativo e inglés>

[cuerpo explicativo opcional]

[pie de página / referencias a issues]
```

### Tipos Permitidos:

- `feat`: Nueva funcionalidad o capacidad.
- `fix`: Corrección de un bug.
- `docs`: Cambios únicamente en documentación.
- `test`: Adición o refactorización de pruebas automatizadas.
- `refactor`: Cambio de código que no arregla un bug ni añade una funcionalidad.
- `perf`: Mejora de rendimiento.
- `chore`: Tareas de mantenimiento, dependencias o tooling.
- `ci`: Modificaciones en pipelines de CI/CD (GitHub Actions).

### Ejemplos:

- `feat(core): add single-flight promise mutex to OAuth token manager`
- `fix(webhooks): use timing-safe comparison to prevent timing attacks`
- `docs(readme): add bilingual quickstart guide for Next.js 14`

---

## 3. Flujo de Trabajo con Ramas (Git Workflow)

- **Rama Principal:** `main` siempre representa la versión estable y candidata a release.
- **Ramas de Trabajo:**
  - `feat/<nombre>` para nuevas características.
  - `fix/<nombre>` para correcciones de bugs.
  - `chore/<nombre>` para mantenimiento.
- **No se permiten commits directos a `main` ni force pushes.** Todo cambio debe ingresar vía Pull Request.

---

## 4. Cambios y Versionado con Changesets

Cualquier cambio que impacte un paquete publicable debe incluir un archivo changeset:

```bash
pnpm changeset
```

El asistente te preguntará qué paquetes han cambiado, el tipo de incremento SemVer (`patch`, `minor`, `major`) y un resumen del cambio.

---

## 5. Arquitectura de Dependencias del Monorepo

- `@wompikit/types`: Paquete hoja. Cero dependencias hacia otros paquetes de WompiKit.
- `@wompikit/core`: Solo depende de `@wompikit/types`. Prohibido depender de frameworks frontend (React, Next, Vue).
- `@wompikit/webhooks`: Standalone. No debe depender de `@wompikit/core`.
- Toda operación de red debe admitir `AbortSignal` e `Idempotency-Key`.
