import { z } from "zod";

/**
 * WompiKit ThemeConfig (§24.2). Serializable, versioned and strictly validated.
 * It only describes presentation tokens: never credentials, amounts, payment
 * state, signature secrets or business rules.
 */

export const THEME_SCHEMA_VERSION = 1 as const;
export const MAX_THEME_IMPORT_BYTES = 64 * 1024;

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "El color debe tener formato HEX de 6 dígitos (#RRGGBB)");

export const themeColorsSchema = z
  .object({
    primary: hexColorSchema,
    accent: hexColorSchema,
    surface: hexColorSchema,
    canvas: hexColorSchema,
    text: hexColorSchema,
    border: hexColorSchema,
    success: hexColorSchema,
    warning: hexColorSchema,
    danger: hexColorSchema,
  })
  .partial()
  .strict();

export const themeConfigSchema = z
  .object({
    schemaVersion: z.literal(THEME_SCHEMA_VERSION).default(THEME_SCHEMA_VERSION),
    name: z.string().trim().min(1).max(80).default("WompiKit"),
    mode: z.enum(["light", "dark", "system"]).default("light"),
    colors: themeColorsSchema.prefault({}),
    radius: z
      .object({
        control: z.number().int().min(0).max(24).default(10),
        card: z.number().int().min(0).max(24).default(16),
      })
      .strict()
      .prefault({}),
    density: z.enum(["compact", "comfortable"]).default("comfortable"),
    typography: z
      .object({
        family: z.enum(["system", "inter", "archivo", "mono"]).default("system"),
        scale: z.enum(["compact", "normal", "comfortable"]).default("normal"),
      })
      .strict()
      .prefault({}),
    components: z
      .object({
        button: z.enum(["solid", "soft", "outline"]).default("solid"),
        input: z.enum(["outlined", "filled"]).default("outlined"),
        card: z.enum(["elevated", "flat", "outlined"]).default("elevated"),
        badge: z.enum(["pill", "square"]).default("pill"),
      })
      .strict()
      .prefault({}),
  })
  .strict();

export type ThemeConfig = z.input<typeof themeConfigSchema>;
export type ThemeMode = NonNullable<ThemeConfig["mode"]>;
export interface ThemeColors {
  primary: string;
  accent: string;
  surface: string;
  canvas: string;
  text: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
}
export type ResolvedThemeConfig = {
  schemaVersion: typeof THEME_SCHEMA_VERSION;
  name: string;
  mode: ThemeMode;
  colors: ThemeColors;
  radius: { control: number; card: number };
  density: "compact" | "comfortable";
  typography: {
    family: "system" | "inter" | "archivo" | "mono";
    scale: "compact" | "normal" | "comfortable";
  };
  components: {
    button: "solid" | "soft" | "outline";
    input: "outlined" | "filled";
    card: "elevated" | "flat" | "outlined";
    badge: "pill" | "square";
  };
};

export const LIGHT_COLORS: ThemeColors = {
  primary: "#1F4FD8",
  accent: "#0A7EA4",
  surface: "#FFFFFF",
  canvas: "#F3F6FB",
  text: "#0C1B33",
  border: "#D5DFED",
  success: "#0A7A5C",
  warning: "#5B4BD6",
  danger: "#BE123C",
};

export const DARK_COLORS: ThemeColors = {
  primary: "#8FB0FF",
  accent: "#4CD7F0",
  surface: "#0E1A2E",
  canvas: "#081120",
  text: "#EAF2FF",
  border: "#263B57",
  success: "#4ADEA6",
  warning: "#B9A8FF",
  danger: "#FF8A9E",
};

export const BASE_THEME: ResolvedThemeConfig = {
  schemaVersion: THEME_SCHEMA_VERSION,
  name: "Base",
  mode: "light",
  colors: LIGHT_COLORS,
  radius: { control: 10, card: 16 },
  density: "comfortable",
  typography: { family: "system", scale: "normal" },
  components: { button: "solid", input: "outlined", card: "elevated", badge: "pill" },
};

export const THEME_PRESETS: Record<"base" | "minimal" | "high-contrast", ResolvedThemeConfig> = {
  base: BASE_THEME,
  minimal: {
    ...BASE_THEME,
    name: "Minimal",
    radius: { control: 6, card: 8 },
    density: "compact",
    components: { button: "outline", input: "outlined", card: "flat", badge: "square" },
  },
  "high-contrast": {
    ...BASE_THEME,
    name: "Contraste alto",
    colors: {
      ...LIGHT_COLORS,
      primary: "#10349E",
      accent: "#065F7A",
      text: "#000000",
      border: "#1B2A44",
      success: "#065C45",
      warning: "#4632B8",
      danger: "#9F1239",
    },
    density: "comfortable",
    components: { button: "solid", input: "outlined", card: "outlined", badge: "pill" },
  },
};

export function resolveTheme(config: ThemeConfig): ResolvedThemeConfig {
  const parsed = themeConfigSchema.parse(config);
  const defaults = parsed.mode === "dark" ? DARK_COLORS : LIGHT_COLORS;
  return {
    schemaVersion: THEME_SCHEMA_VERSION,
    name: parsed.name,
    mode: parsed.mode,
    colors: {
      primary: parsed.colors.primary ?? defaults.primary,
      accent: parsed.colors.accent ?? defaults.accent,
      surface: parsed.colors.surface ?? defaults.surface,
      canvas: parsed.colors.canvas ?? defaults.canvas,
      text: parsed.colors.text ?? defaults.text,
      border: parsed.colors.border ?? defaults.border,
      success: parsed.colors.success ?? defaults.success,
      warning: parsed.colors.warning ?? defaults.warning,
      danger: parsed.colors.danger ?? defaults.danger,
    },
    radius: parsed.radius,
    density: parsed.density,
    typography: parsed.typography,
    components: parsed.components,
  };
}

// ---------------------------------------------------------------------------
// WCAG contrast (§25.1)
// ---------------------------------------------------------------------------

export function parseHex(hex: string): [number, number, number] {
  const normalized = hexColorSchema.parse(hex).slice(1);
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

export function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

export function relativeLuminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = parseHex(hex);
  const linear = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export function mixHex(a: string, b: string, weightB: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const w = Math.min(1, Math.max(0, weightB));
  return toHex([
    ca[0] * (1 - w) + cb[0] * w,
    ca[1] * (1 - w) + cb[1] * w,
    ca[2] * (1 - w) + cb[2] * w,
  ]);
}

export function pickReadableForeground(
  background: string,
  dark = "#0C1B33",
  light = "#FFFFFF"
): string {
  return contrastRatio(dark, background) >= contrastRatio(light, background) ? dark : light;
}

export function ensureContrast(foreground: string, background: string, minimum = 4.5): string {
  if (contrastRatio(foreground, background) >= minimum) return foreground;
  const target = pickReadableForeground(background);
  for (let step = 1; step <= 20; step++) {
    const candidate = mixHex(foreground, target, step / 20);
    if (contrastRatio(candidate, background) >= minimum) return candidate;
  }
  return target;
}

export interface ContrastCheck {
  pair: string;
  foreground: string;
  background: string;
  ratio: number;
  required: number;
  pass: boolean;
}

export function checkThemeContrast(config: ThemeConfig): ContrastCheck[] {
  const { colors } = resolveTheme(config);
  const primaryContrast = pickReadableForeground(colors.primary);
  const pairs: Array<[string, string, string, number]> = [
    ["text / canvas", colors.text, colors.canvas, 4.5],
    ["text / surface", colors.text, colors.surface, 4.5],
    ["primaryContrast / primary", primaryContrast, colors.primary, 4.5],
    ["primary / surface", colors.primary, colors.surface, 3],
    ["accent / surface", colors.accent, colors.surface, 3],
    ["success / surface", colors.success, colors.surface, 4.5],
    ["warning / surface", colors.warning, colors.surface, 4.5],
    ["danger / surface", colors.danger, colors.surface, 4.5],
  ];
  return pairs.map(([pair, foreground, background, required]) => {
    const ratio = contrastRatio(foreground, background);
    return { pair, foreground, background, ratio, required, pass: ratio >= required };
  });
}

export function isThemeAccessible(config: ThemeConfig): boolean {
  return checkThemeContrast(config).every((check) => check.pass);
}

// ---------------------------------------------------------------------------
// CSS variable generation and safe import/export (§24.2, §24.3, UX-13)
// ---------------------------------------------------------------------------

const FONT_STACKS: Record<ResolvedThemeConfig["typography"]["family"], string> = {
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  inter: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  archivo: '"Archivo", system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: "ui-monospace, SFMono-Regular, Consolas, monospace",
};

export function themeToCssVars(config: ThemeConfig): Record<string, string> {
  const theme = resolveTheme(config);
  const { colors } = theme;
  const primaryContrast = pickReadableForeground(colors.primary);
  const mutedLight = mixHex(colors.text, colors.surface, 0.42);
  const muted = ensureContrast(mutedLight, colors.canvas, 4.5);
  const semanticBg = (color: string) => mixHex(color, colors.surface, 0.86);
  const semanticFg = (color: string) => ensureContrast(color, semanticBg(color), 4.5);

  const vars: Record<string, string> = {
    "--wk-canvas": colors.canvas,
    "--wk-surface": colors.surface,
    "--wk-surface-alt": mixHex(colors.canvas, colors.surface, 0.5),
    "--wk-text": colors.text,
    "--wk-text-muted": muted,
    "--wk-border": colors.border,
    "--wk-primary": colors.primary,
    "--wk-primary-contrast": primaryContrast,
    "--wk-accent": colors.accent,
    "--wk-success": colors.success,
    "--wk-warning": colors.warning,
    "--wk-danger": colors.danger,
    "--wk-focus": theme.mode === "dark" ? "#A6C0FF" : "#1F4FD8",
    "--wk-success-bg": semanticBg(colors.success),
    "--wk-success-fg": semanticFg(colors.success),
    "--wk-warning-bg": semanticBg(colors.warning),
    "--wk-warning-fg": semanticFg(colors.warning),
    "--wk-danger-bg": semanticBg(colors.danger),
    "--wk-danger-fg": semanticFg(colors.danger),
    "--wk-info-bg": semanticBg(colors.primary),
    "--wk-info-fg": semanticFg(colors.primary),
    "--wk-radius-control": `${theme.radius.control}px`,
    "--wk-radius-card": `${theme.radius.card}px`,
    "--wk-radius-pill": theme.components.badge === "pill" ? "999px" : "6px",
    "--wk-font-sans": FONT_STACKS[theme.typography.family],
    "--wk-card-padding": theme.density === "compact" ? "16px" : "20px",
    "--wk-shadow-card":
      theme.components.card === "flat"
        ? "none"
        : theme.components.card === "outlined"
          ? "none"
          : "0 1px 2px rgba(12, 27, 51, 0.04), 0 10px 26px -22px rgba(12, 27, 51, 0.35)",
  };

  if (theme.components.button === "soft") {
    vars["--wk-btn-primary-bg"] = semanticBg(colors.primary);
    vars["--wk-btn-primary-fg"] = semanticFg(colors.primary);
    vars["--wk-btn-primary-border"] = "transparent";
  } else if (theme.components.button === "outline") {
    vars["--wk-btn-primary-bg"] = "transparent";
    vars["--wk-btn-primary-fg"] = colors.primary;
    vars["--wk-btn-primary-border"] = colors.primary;
  } else {
    vars["--wk-btn-primary-bg"] = colors.primary;
    vars["--wk-btn-primary-fg"] = primaryContrast;
    vars["--wk-btn-primary-border"] = "transparent";
  }

  vars["--wk-input-bg"] = theme.components.input === "filled" ? colors.canvas : colors.surface;
  return vars;
}

export function themeToCss(config: ThemeConfig, selector = "[data-wk-theme]"): string {
  const vars = themeToCssVars(config);
  const lines = Object.entries(vars).map(([key, value]) => `  ${key}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}\n`;
}

export function exportThemeJson(config: ThemeConfig): string {
  return `${JSON.stringify(resolveTheme(config), null, 2)}\n`;
}

export type ImportThemeResult =
  { ok: true; config: ResolvedThemeConfig } | { ok: false; error: string };

const FORBIDDEN_TAGS = ["script", "style", "iframe", "img"] as const;

function isWhitespace(char: string | undefined): boolean {
  return char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f";
}

/** Linear O(n) scan: avoids backtracking regexes on untrusted import strings. */
export function containsForbiddenMarkup(raw: string): boolean {
  const lower = raw.toLowerCase();
  if (lower.includes("@import") || lower.includes("url(") || lower.includes("javascript:")) {
    return true;
  }
  for (let i = 0; i < lower.length; i += 1) {
    if (lower[i] !== "<") continue;
    let j = i + 1;
    while (isWhitespace(lower[j])) j += 1;
    if (lower[j] === "/") {
      j += 1;
      while (isWhitespace(lower[j])) j += 1;
    }
    for (const tag of FORBIDDEN_TAGS) {
      if (!lower.startsWith(tag, j)) continue;
      const next = lower[j + tag.length];
      if (next === undefined || !/[a-z0-9_-]/i.test(next)) return true;
    }
  }
  return false;
}

export function importThemeJson(raw: string): ImportThemeResult {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false, error: "El archivo está vacío." };
  }
  if (new TextEncoder().encode(raw).length > MAX_THEME_IMPORT_BYTES) {
    return { ok: false, error: "El archivo supera el límite de 64 KB." };
  }
  if (containsForbiddenMarkup(raw)) {
    return {
      ok: false,
      error: "El archivo contiene contenido no permitido (HTML, CSS externo o scripts).",
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "El JSON no es válido." };
  }
  const result = themeConfigSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      error: `Esquema inválido: ${result.error.issues.map((i) => i.path.join(".") || "raíz").join(", ")}`,
    };
  }
  const config = resolveTheme(result.data);
  const checks = checkThemeContrast(config);
  const failed = checks.filter((check) => !check.pass);
  if (failed.length > 0) {
    return {
      ok: false,
      error: `Contraste insuficiente (WCAG AA) en: ${failed.map((check) => check.pair).join(", ")}.`,
    };
  }
  return { ok: true, config };
}
