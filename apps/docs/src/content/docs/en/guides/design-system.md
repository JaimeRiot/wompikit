---

title: Design system and appearance
description: Shared tokens, light/dark/system themes, the appearance editor, and customization limits.
---

WompiKit uses a single internal design system (`@wompikit/theme`) so that Playground, Cloud, Docs, the React components, Checkout, and the Integration Lab SV UI share the same visual foundation. The package is private to the monorepo: it is **not published to npm** and is not part of the public SDK contract.

:::note[Strictly visual scope]
Tokens, presets, and the "Apariencia" (Appearance) editor only change presentation (colors, typography, radii, density, and component variants). They never modify amounts, webhook signatures, credentials, transaction states, retries, or Integration Lab SV logic.
:::

## `--wk-*` tokens

All tokens are declared as custom properties in `packages/theme/src/tokens.css` and consumed through aliases in each surface. The base palette is a cool, technical-console palette: blue-tinted neutrals, cobalt primary, cyan accent, violet simulation cues, and semantic states without warm hues.

| Group             | Examples                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Color             | `--wk-canvas`, `--wk-surface`, `--wk-text`, `--wk-border`, `--wk-primary`, `--wk-accent`, `--wk-success`, `--wk-warning`, `--wk-danger` |
| Semantic surfaces | `--wk-success-bg`, `--wk-success-fg`, `--wk-warning-bg`, `--wk-danger-bg`, `--wk-info-bg`                                               |
| Typography        | `--wk-font-sans`, `--wk-font-mono`, `--wk-text-xs` … `--wk-text-h1`                                                                     |
| Spacing and shape | `--wk-space-1` … `--wk-space-16`, `--wk-radius-control`, `--wk-radius-card`, `--wk-shadow-card`                                         |
| Accessibility     | `--wk-focus-ring`, `--wk-tap-min`, `--wk-control-height`, `--wk-motion-fast`                                                            |

`tokens.css` declares variables only; it introduces no global rules on `body`, `button`, `input`, or other host elements. Primitives in `components.css` use the isolated `.wk-*` prefix. `@wompikit/react` (`.wompi-*`) and `@wompikit/checkout` (`.wompi-checkout-*`) styles map `--wompi-*` / `--wompi-checkout-*` to `--wk-*` with fallback values, so they work even without importing the theme stylesheet.

## Themes and accessibility

- `data-wk-theme="light" | "dark"` and `color-scheme` on `:root`.
- `system` mode follows `prefers-color-scheme` and reacts to OS changes.
- `prefers-reduced-motion` disables transitions and animations.
- `checkThemeContrast(config)` and `isThemeAccessible(config)` verify 8 WCAG 2.2 AA contrast pairs. The editor only shows `AA 8/8` when all pass.
- Included presets: `Base`, `Minimal`, and `Contraste alto` (high contrast, with a dark-mode palette).

## "Apariencia" (Appearance) editor

Available in the **Apariencia** tab of the Playground (`http://127.0.0.1:3001/#appearance`). It lets you:

1. Pick `Claro` (light), `Oscuro` (dark), or `Sistema` (system) mode and a preset.
2. Adjust the 9 colors via picker or HEX, control/card radii, density, font family and scale, and button/input/card/badge variants.
3. Undo/redo (up to 20 steps) and restore defaults with confirmation.
4. Save to browser `localStorage` (with in-memory fallback when storage is unavailable).
5. Export JSON/CSS, copy CSS, and import JSON with strict validation.
6. Preview at 320, 390, 768, 1024, and 1440 px and in normal, loading, error, success, and disabled states.

The desktop view uses a 340 px control rail and an isolated preview area; on mobile the controls stack above the preview and the initial preview width is set to 320 px.

`importThemeJson` rejects empty files, files larger than 64 KB, invalid schemas, HTML/scripts/`@import`/`url(`/`javascript:`, and palettes that fail WCAG AA.

```ts
import { BASE_THEME, themeToCss, checkThemeContrast } from "@wompikit/theme";

const css = themeToCss(BASE_THEME, "[data-wk-theme]");
const checks = checkThemeContrast(BASE_THEME);
```

## Integration Lab SV UI

The **Integration Lab SV** tab of the Playground (`http://127.0.0.1:3001/#lab`) connects to the local emulator at `http://127.0.0.1:4010` (OAuth on `:4011`) and offers:

- Permanent banner `SIMULACIÓN — NO MUEVE DINERO REAL`.
- Server status, contract version, and Wompi SV adapter.
- Scenarios (`PUT /_lab/scenario`), request inspector, synthetic transactions, webhooks, and virtual clock/reset.
- Offline state with the exact commands to start the Lab.

The emulator allows CORS only for loopback origins (`127.0.0.1`, `localhost`, `::1`) when bound to loopback, or for exact origins listed in `corsOrigins`. It never uses a wildcard `*`.

## Customization in host applications

When consuming `@wompikit/react` or `@wompikit/checkout`, you may override only the `--wompi-*` / `--wompi-checkout-*` variables on your own container without affecting unrelated host elements:

```css
.my-app {
  --wompi-primary: #1f4fd8;
  --wompi-radius-control: 10px;
}
```

Token changes that fail AA contrast and arbitrary CSS injection from the editor are not supported.
