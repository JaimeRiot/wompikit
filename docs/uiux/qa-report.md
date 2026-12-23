# Reporte QA UI/UX — Integration Lab SV Parte II (D2/D3)

**Fecha:** 23 de diciembre de 2026
**Rama base:** `main` tras PR #36 (`5c2237f`)
**Inventario previo:** [`visual-inventory.md`](visual-inventory.md)
**Regla de evidencia:** solo se registran pruebas ejecutadas; lo no ejecutado se marca explícitamente como pendiente.

## 1. Alcance

Modernización visual transversal sin tocar lógica de pagos, importes, firma de webhooks, credenciales ni contrato del Integration Lab SV:

- `@wompikit/theme` (privado): tokens `--wk-*`, primitivos `.wk-*`, `ThemeConfig`, presets, contraste WCAG, export/import seguro.
- `apps/playground`: `SurfaceSwitcher` (`Playground` / `Integration Lab SV` / `Apariencia`), `LabPanel` y `AppearanceEditor`.
- `apps/cloud`, `apps/docs`, `packages/react`, `packages/checkout`: alineación de variables a `--wk-*` con valores de respaldo, sin reglas globales nuevas.
- `packages/integration-lab`: CORS restringido a orígenes loopback (o `corsOrigins` / `LAB_CORS_ORIGINS`) para permitir la conexión del panel UI del navegador.

## 2. Resultados de comandos

| Comando          | Resultado                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm lint`      | 400 archivos, 0 errores, 0 advertencias                                                         |
| `pnpm typecheck` | 26/26 tareas                                                                                    |
| `pnpm build`     | 18/18 tareas; docs 46 archivos `index.html` (incluye ES/EN `guides/design-system`)              |
| `pnpm test`      | 23/23 tareas; `@wompikit/integration-lab` 39/39 pruebas (incluye CORS), `@wompikit/theme` 12/12 |

## 3. Evidencia de navegador (real)

Servidores locales: Playground `http://127.0.0.1:3001/`, Integration Lab SV REST `http://127.0.0.1:4010`, OAuth `http://127.0.0.1:4011`.

| Superficie                           | URL                                                 | Observación verificada                                                                                                                                                       |
| ------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playground                           | `http://127.0.0.1:3001/`                            | Selector de superficies, hero, pestañas, aviso de simulación, progreso de checkout.                                                                                          |
| Integration Lab SV                   | `http://127.0.0.1:3001/#lab`                        | Banner `SIMULACIÓN — NO MUEVE DINERO REAL`, conexión activa (`Servidor local: Activo`, `Contrato 1.0.0 · wompi-sv`), vistas Inicio / Escenarios / Inspector / Transacciones. |
| Escenario real                       | `PUT /_lab/scenario` vía botón «Preparar escenario» | `GET /_lab/state` devolvió `scenario: "approved"`, `when: { method: "POST", path: "/TransaccionCompra" }`, `remaining: 1`.                                                   |
| Apariencia (claro)                   | `http://127.0.0.1:3001/#appearance`                 | Presets, tema, selectores HEX, «Contraste WCAG AA verificado (8 pares)».                                                                                                     |
| Apariencia (oscuro)                  | botón `Oscuro`                                      | Paleta oscura aplicada (`#93B4FF` primario), fondos y bordes coherentes.                                                                                                     |
| Apariencia (contraste alto + oscuro) | botón `Contraste alto`                              | Paleta `#C7DAFF` aplicada, 8/8 pares AA.                                                                                                                                     |
| Vista previa 320 px                  | botón `320 px`, estado `normal`                     | Una sola columna, `$25.50 USD` sin cortes, badge contenido, CTA accesible.                                                                                                   |

**Defectos detectados y corregidos durante QA:**

1. El panel del Lab mostraba «Servidor local no disponible» aunque `/_lab/health` respondía 200: al emulador le faltaba CORS. Se añadió middleware CORS loopback-only + preflight `OPTIONS` y prueba automatizada.
2. El botón `Oscuro` cambiaba el estado del control pero mantenía la paleta clara porque `BASE_THEME` fija los 9 colores y las variables en línea ganaban a `[data-wk-theme="dark"]`. Se hizo conmutación de paleta según modo (`LIGHT_COLORS` / `DARK_COLORS`, incluido `system`) y presets adaptados al modo.
3. A 320 px en la vista previa, `$25.50 USD` se partía en `$25.5 / 0 / USD` y el badge desbordaba la tarjeta. Se añadió `container-type: inline-size` y `@container (max-width: 420px)` para colapsar `.wk-grid-2` a una columna y ajustar tipografía/badge.

## 4. Verificaciones automáticas

- **Contraste WCAG 2.2 AA** (`checkThemeContrast`, 8 pares por configuración):
  - `Base` claro 8/8 (margen mínimo 1.19×), `Base` oscuro 8/8 (1.60×)
  - `Minimal` claro 8/8 (1.19×), `Minimal` oscuro 8/8 (1.60×)
  - `Contraste alto` claro 8/8 (1.86×), `Contraste alto` oscuro 8/8 (2.19×)
- **Importación segura** (`importThemeJson`): rechaza vacío, >64 KB, `<script>`, `@import`, etiquetas ofuscadas con mucho espacio (escaneo lineal O(n), sin ReDoS), contraste insuficiente y claves extra (`financialLogic`).
- **Aislamiento de CSS host**: 0 selectores globales de elemento (`body`, `html`, `*`, `button`, `input`, `select`, `textarea`, `a`, `h1`–`h6`, `p`) en `tokens.css`, `components.css`, `wompi-theme.css` y `checkout.css`.
- **Responsive**: reglas `max-width: 359/420/560/760`, `@container (max-width: 420px)` y `prefers-reduced-motion` presentes en las superficies correspondientes.
- **CORS del Lab**: `Origin: http://127.0.0.1:3001` → `Access-Control-Allow-Origin: http://127.0.0.1:3001`, `Vary: Origin`; preflight `OPTIONS` → 204; `Origin: https://evil.example` → sin header CORS.

## 5. Estado de UX-01..UX-15

| Criterio                     | Estado                             | Base de evidencia                                                                                                                      |
| ---------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| UX-01 Inventario real        | Cumplido                           | `visual-inventory.md` §2 (6 superficies)                                                                                               |
| UX-02 Viewport 320 px        | Cumplido para preview y reglas CSS | Captura 320 px del editor; `@media (max-width: 359px)` + `@container`                                                                  |
| UX-03 Matriz §17             | **Parcial**                        | Verificados 320/390/768/1024/1440 en preview del editor; falta recorrido de navegador real en los 13 anchos                            |
| UX-04 Desktop ≥1440          | Cumplido en layout                 | `--wk-max-dashboard: 1440px`, `--wk-max-content: 75ch`, `.lab-scenario-grid` 3 columnas ≥1200                                          |
| UX-05 Estados de componentes | Cumplido                           | `.wk-btn`/`.wk-input`/`.wk-alert`/`.wk-skeleton`/`.wk-empty` + estados `normal/loading/error/success/disabled` en preview              |
| UX-06 Accesibilidad          | **Parcial**                        | Roles ARIA, `aria-pressed`, `focus-visible`, 8/8 AA verificados; falta auditoría automatizada tipo axe y recorrido completo de teclado |
| UX-07 Temas                  | Cumplido                           | Claro/oscuro/sistema + `prefers-reduced-motion` verificados en navegador                                                               |
| UX-08 Editor                 | Cumplido                           | Colores, presets, radios, densidad, tipografía, variantes, undo/redo, restaurar, export/import, preview 320–1440                       |
| UX-09 Aislamiento SDK        | Cumplido                           | 0 selectores globales de elemento en los 4 CSS                                                                                         |
| UX-10 Protección funcional   | Cumplido                           | `pnpm test` 23/23; Lab 39/39                                                                                                           |
| UX-11 Ficción identificable  | Cumplido                           | Banner persistente en Playground, Lab UI y checkout simulado; badge `DEMO` en Cloud                                                    |
| UX-12 Tablas y logs a 320 px | **Parcial**                        | `.wk-table-wrap` con `overflow-x: auto`; falta inspección visual de tablas de Cloud a 320 px                                           |
| UX-13 Editor seguro          | Cumplido                           | `importThemeJson` rechaza 6 vectores; sin tocar credenciales ni lógica                                                                 |
| UX-14 Documentación          | Cumplido                           | Guías ES/EN `guides/design-system.md`, README, `packages/theme/README.md`, `packages/integration-lab/README.md`                        |
| UX-15 Evidencia              | Cumplido                           | Este reporte + capturas de navegador reales descritas en §3                                                                            |

## 6. Riesgos y pendientes

1. Ejecutar auditoría automatizada de accesibilidad (axe/Lighthouse) y recorrido manual completo de teclado sobre todas las superficies.
2. Completar la matriz de 13 anchos en navegador real (320/360/375/390/414/480/600/768/820/1024/1280/1440/1920) con capturas por superficie.
3. Integrar capturas PNG como artefactos del PR (este documento describe capturas reales tomadas durante la sesión; los binarios no se versionan en el repositorio).
