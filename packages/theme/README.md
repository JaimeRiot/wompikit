# @wompikit/theme

Sistema de tokens y configuración de apariencia para las superficies visuales de WompiKit (privado, experimental).

- `tokens.css`: variables `--wk-*` para modo claro/oscuro, densidad, escala tipográfica, radios, sombras, foco y movimiento. Solo declara custom properties; no introduce reglas globales de `body`, `button` ni `input`.
- `components.css`: primitivas presentacionales aisladas bajo `.wk-*` (tarjetas, botones, campos, alertas, badges, tablas, tabs, skeletons, estados vacíos, banner de simulación).
- `src/index.ts`: `themeConfigSchema` (Zod, `schemaVersion: 1`), presets `Base` / `Minimal` / `Contraste alto`, cálculo de contraste WCAG 2.2 AA, generación de CSS variables, exportación JSON/CSS e importación segura (máximo 64 KB, sin HTML/CSS externo ni scripts).

## Uso

```ts
import { BASE_THEME, checkThemeContrast, exportThemeJson, themeToCss } from "@wompikit/theme";
```

```css
@import "@wompikit/theme/tokens.css";
@import "@wompikit/theme/components.css";
```

El editor «Apariencia» del Playground consume este paquete; ningún ajuste visual modifica importes, pagos, firma de webhooks, credenciales ni lógica del SDK.
