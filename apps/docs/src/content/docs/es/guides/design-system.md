---

title: Sistema de diseño y apariencia
description: Tokens compartidos, temas claro/oscuro/sistema, editor de apariencia y límites de personalización visual.
---

WompiKit utiliza un único sistema de diseño interno (`@wompikit/theme`) para que Playground, Cloud, Docs, los componentes de React, Checkout y la interfaz del Integration Lab SV compartan la misma base visual. El paquete es privado del monorepo: **no se publica en npm** y no forma parte del contrato público del SDK.

:::note[Alcance estrictamente visual]
Los tokens, presets y el editor «Apariencia» solo cambian presentación (colores, tipografía, radios, densidad y variantes de componentes). Nunca modifican importes, firma de webhooks, credenciales, estados de transacción, reintentos ni la lógica del Integration Lab SV.
:::

## Tokens `--wk-*`

Todos los tokens se declaran como custom properties en `packages/theme/src/tokens.css` y se consumen mediante alias en cada superficie. La paleta base es fría y propia de una consola técnica: neutros azulados, azul cobalto como color primario, cian como acento, violeta para avisos de simulación y estados semánticos sin tonos cálidos.

| Grupo                  | Ejemplos                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Color                  | `--wk-canvas`, `--wk-surface`, `--wk-text`, `--wk-border`, `--wk-primary`, `--wk-accent`, `--wk-success`, `--wk-warning`, `--wk-danger` |
| Superficies semánticas | `--wk-success-bg`, `--wk-success-fg`, `--wk-warning-bg`, `--wk-danger-bg`, `--wk-info-bg`                                               |
| Tipografía             | `--wk-font-sans`, `--wk-font-mono`, `--wk-text-xs` … `--wk-text-h1`                                                                     |
| Espaciado y forma      | `--wk-space-1` … `--wk-space-16`, `--wk-radius-control`, `--wk-radius-card`, `--wk-shadow-card`                                         |
| Accesibilidad          | `--wk-focus-ring`, `--wk-tap-min`, `--wk-control-height`, `--wk-motion-fast`                                                            |

`tokens.css` solo declara variables; no introduce reglas globales sobre `body`, `button`, `input` ni otros elementos del host. Los primitivos en `components.css` usan el prefijo aislado `.wk-*`. Los estilos de `@wompikit/react` (`.wompi-*`) y `@wompikit/checkout` (`.wompi-checkout-*`) asignan `--wompi-*` / `--wompi-checkout-*` a `--wk-*` con valores de respaldo, de modo que funcionan incluso sin importar la hoja del tema.

## Temas y accesibilidad

- `data-wk-theme="light" | "dark"` y `color-scheme` en `:root`.
- Modo `system` sigue `prefers-color-scheme` y reacciona a cambios del sistema.
- `prefers-reduced-motion` desactiva transiciones y animaciones.
- `checkThemeContrast(config)` y `isThemeAccessible(config)` verifican 8 pares de contraste WCAG 2.2 AA. El editor muestra `AA 8/8` únicamente cuando todos pasan.
- Presets incluidos: `Base`, `Minimal` y `Contraste alto` (con paleta adaptada a modo oscuro).

## Editor «Apariencia»

Disponible en la pestaña **Apariencia** del Playground (`http://127.0.0.1:3001/#appearance`). Permite:

1. Elegir tema `Claro`, `Oscuro` o `Sistema` y presets.
2. Ajustar los 9 colores mediante selector o HEX, radios de control/tarjeta, densidad, familia y escala tipográfica, y variantes de botón/input/tarjeta/insignia.
3. Deshacer/rehacer (hasta 20 pasos) y restaurar valores por defecto con confirmación.
4. Guardar en `localStorage` del navegador (con respaldo en memoria si el almacenamiento no está disponible).
5. Exportar JSON/CSS, copiar CSS e importar JSON con validación estricta.
6. Previsualizar a 320, 390, 768, 1024 y 1440 px y en estados normal, cargando, error, éxito y deshabilitado.

La vista de escritorio usa una columna de controles de 340 px y un área de vista previa aislada; en móvil los controles se apilan sobre la vista previa y el ancho inicial se ajusta a 320 px.

`importThemeJson` rechaza archivos vacíos, mayores a 64 KB, esquemas inválidos, HTML/scripts/`@import`/`url(`/`javascript:` y paletas que no cumplan WCAG AA.

```ts
import { BASE_THEME, themeToCss, checkThemeContrast } from "@wompikit/theme";

const css = themeToCss(BASE_THEME, "[data-wk-theme]");
const checks = checkThemeContrast(BASE_THEME);
```

## Panel UI del Integration Lab SV

La pestaña **Integration Lab SV** del Playground (`http://127.0.0.1:3001/#lab`) conecta con el emulador local en `http://127.0.0.1:4010` (OAuth en `:4011`) y ofrece:

- Banner permanente `SIMULACIÓN — NO MUEVE DINERO REAL`.
- Estado del servidor, contrato y adaptador Wompi SV.
- Escenarios (`PUT /_lab/scenario`), inspector de solicitudes, transacciones ficticias, webhooks y reloj virtual/reset.
- Modo sin conexión con los comandos exactos para levantar el Lab.

El emulador permite CORS únicamente a orígenes loopback (`127.0.0.1`, `localhost`, `::1`) cuando escucha en loopback, o a orígenes exactos declarados en `corsOrigins`. Nunca usa comodín `*`.

## Personalización en aplicaciones host

Si consume `@wompikit/react` o `@wompikit/checkout`, puede sobrescribir únicamente las variables `--wompi-*` / `--wompi-checkout-*` en el contenedor de su aplicación sin afectar otros elementos:

```css
.mi-app {
  --wompi-primary: #1f4fd8;
  --wompi-radius-control: 10px;
}
```

No se admiten cambios de tokens que incumplan contraste AA ni inyección de CSS arbitrario desde el editor.
