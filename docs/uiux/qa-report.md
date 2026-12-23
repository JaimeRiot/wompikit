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
| `pnpm build`     | 18/18 tareas; docs 47 páginas (incluye ES/EN `guides/design-system`)                            |
| `pnpm test`      | 23/23 tareas; `@wompikit/integration-lab` 39/39 pruebas (incluye CORS), `@wompikit/theme` 12/12 |

## 3. Evidencia de navegador (real)

Servidores locales: Playground `http://127.0.0.1:3001/`, Integration Lab SV REST `http://127.0.0.1:4010`, OAuth `http://127.0.0.1:4011`.

| Superficie                           | URL                                                 | Observación verificada                                                                                                                                                       |
| ------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playground                           | `http://127.0.0.1:3001/`                            | Selector de superficies, hero, pestañas, aviso de simulación, progreso de checkout.                                                                                          |
| Integration Lab SV                   | `http://127.0.0.1:3001/#lab`                        | Banner `SIMULACIÓN — NO MUEVE DINERO REAL`, conexión activa (`Servidor local: Activo`, `Contrato 1.0.0 · wompi-sv`), vistas Inicio / Escenarios / Inspector / Transacciones. |
| Escenario real                       | `PUT /_lab/scenario` vía botón «Preparar escenario» | `GET /_lab/state` devolvió `scenario: "approved"`, `when: { method: "POST", path: "/TransaccionCompra" }`, `remaining: 1`.                                                   |
| Apariencia (claro)                   | `http://127.0.0.1:3001/#appearance`                 | Presets, tema, selectores HEX, «Contraste WCAG AA verificado (8 pares)».                                                                                                     |
| Apariencia (oscuro)                  | botón `Oscuro`                                      | Paleta oscura aplicada (`#8FB0FF` primario), fondos y bordes coherentes.                                                                                                     |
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

## 7. Rediseño de consola de pruebas (2026-12-23)

Segunda pasada visual centrada en las tres superficies de prueba del Playground (`Playground`, `Integration Lab SV` y `Apariencia`), sin cambios de lógica de pagos, credenciales, firma de webhooks ni contrato del Lab.

**Decisiones visuales:**

- Paleta fría de consola técnica: neutros azulados, primario cobalto `#1F4FD8`, acento cian `#0A7EA4`, avisos de simulación en violeta `#5B4BD6` (sin tonos cálidos) y estados semánticos en verde azulado y rosa frío. Se actualizaron los tokens de `@wompikit/theme`, los presets y los valores de respaldo de `@wompikit/react` y `@wompikit/checkout`.
- Shell único con marca, navegación de superficies y estado de modo; las tres superficies permanecen montadas y solo se ocultan, por lo que cambiar de tema o visitar el Lab no reinicia el checkout ni los formularios.
- Playground: encabezado compacto, pestañas subrayadas y espacios de trabajo simétricos de dos paneles para Enlaces, Tokenización, Notificaciones y 3D Secure; Pago guiado alineado al ancho del espacio de trabajo.
- Integration Lab SV: cabecera con banner de simulación compacto, barra de conexión con estado, tarjetas de estado, escenarios filtrables en rejilla, inspector de solicitudes maestro-detalle con cuerpo redactado, tablas legibles y confirmación de reinicio con cancelar.
- Apariencia: columna de controles de 340 px (tema, presets, 9 colores, forma, tipografía, componentes, archivo y contraste desplegable) y vista previa aislada con ancho/estado; las variantes de botón, input, tarjeta e insignia ahora alimentan de verdad a los primitivos `.wk-*`.
- Se corrigió la lectura asíncrona de `params`/`searchParams` en la página de enlace simulado para mostrar el identificador.

**Verificación ejecutada:**

| Comprobación      | Resultado                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm lint`       | 402 archivos, 0 errores, 0 advertencias                                                                                                                                                    |
| `pnpm typecheck`  | 26/26 tareas                                                                                                                                                                               |
| `pnpm test`       | 23/23 tareas; theme 12/12, checkout 18/18, react 22/22                                                                                                                                     |
| `pnpm build`      | 18/18 tareas; docs 47 páginas                                                                                                                                                              |
| Navegador 1440 px | Playground (5 pestañas), Lab (Inicio, Escenarios, Solicitudes, Transacciones, Webhooks, Reloj) y Apariencia en claro y oscuro                                                              |
| Navegador 320 px  | Sin scroll horizontal global (`scrollWidth === innerWidth === 320`) en Playground, Lab y Apariencia; controles de vista previa envueltos                                                   |
| Interacciones     | Enlace de pago generado, tokenización correcta, webhook verificado HTTP 200, escenario activo, inspector con cuerpo redactado, reset con cancelar/confirmar, conexión offline con comandos |
| Apariencia        | Preset Minimal y variantes outline/filled aplicadas en la vista previa, guardado persistido tras recargar, restauración a Base y estado del Playground conservado al cambiar de superficie |

**Pendiente honesto:** auditoría automatizada axe/Lighthouse y recorrido completo de teclado en las tres superficies; el resto de la matriz de 13 anchos no se repitió en esta pasada.
