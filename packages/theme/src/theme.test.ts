import { describe, expect, it } from "vitest";
import {
  BASE_THEME,
  checkThemeContrast,
  containsForbiddenMarkup,
  contrastRatio,
  DARK_COLORS,
  exportThemeJson,
  importThemeJson,
  isThemeAccessible,
  LIGHT_COLORS,
  MAX_THEME_IMPORT_BYTES,
  resolveTheme,
  THEME_PRESETS,
  themeConfigSchema,
  themeToCss,
  themeToCssVars,
} from "./index.js";

describe("WCAG contrast", () => {
  it("computes known reference ratios", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 1);
    expect(contrastRatio("#122338", "#F5F7FA")).toBeGreaterThan(12);
  });

  it("all presets pass WCAG AA pairs", () => {
    for (const [name, preset] of Object.entries(THEME_PRESETS)) {
      expect(isThemeAccessible(preset), `preset ${name}`).toBe(true);
    }
  });

  it("light and dark default palettes pass AA", () => {
    expect(isThemeAccessible({ ...BASE_THEME, colors: LIGHT_COLORS })).toBe(true);
    expect(isThemeAccessible({ ...BASE_THEME, mode: "dark", colors: DARK_COLORS })).toBe(true);
  });

  it("detects insufficient contrast", () => {
    const checks = checkThemeContrast({
      ...BASE_THEME,
      colors: { text: "#CCCCCC", canvas: "#FFFFFF", surface: "#FFFFFF" },
    });
    expect(checks.some((check) => !check.pass)).toBe(true);
  });
});

describe("ThemeConfig schema and export", () => {
  it("validates strict schema and rejects unknown keys", () => {
    expect(themeConfigSchema.safeParse(BASE_THEME).success).toBe(true);
    expect(themeConfigSchema.safeParse({ ...BASE_THEME, script: "alert(1)" }).success).toBe(false);
    expect(themeConfigSchema.safeParse({ ...BASE_THEME, schemaVersion: 99 }).success).toBe(false);
  });

  it("generates CSS variables with no arbitrary selectors", () => {
    const css = themeToCss(BASE_THEME);
    expect(css).toContain("[data-wk-theme]");
    expect(css).toContain("--wk-primary: #1F4FD8;");
    expect(css).not.toContain("<");
    expect(css).not.toContain("url(");
    expect(Object.keys(themeToCssVars(BASE_THEME)).length).toBeGreaterThan(20);
  });

  it("round-trips JSON export/import", () => {
    const raw = exportThemeJson(THEME_PRESETS.minimal);
    const result = importThemeJson(raw);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.config.radius.card).toBe(8);
  });
});

describe("safe import (UX-13)", () => {
  it("rejects HTML, CSS imports and script fragments", () => {
    expect(importThemeJson("<script>alert(1)</script>").ok).toBe(false);
    const injected = JSON.parse(exportThemeJson(BASE_THEME)) as {
      colors: Record<string, unknown>;
    };
    injected.colors.css = "@import url(x)";
    expect(importThemeJson(JSON.stringify(injected)).ok).toBe(false);
    expect(importThemeJson("not json").ok).toBe(false);
  });

  it("rejects obfuscated script tags without regex backtracking", () => {
    expect(containsForbiddenMarkup(`<${"a".repeat(20_000)}`)).toBe(false);
    expect(containsForbiddenMarkup(`<${" ".repeat(200)}/  ScRiPt >`)).toBe(true);
    expect(importThemeJson(`<${" ".repeat(20_000)}/ script>`).ok).toBe(false);
  });

  it("rejects files larger than 64 KB", () => {
    const padding = "a".repeat(MAX_THEME_IMPORT_BYTES);
    const big = `${exportThemeJson(BASE_THEME).slice(0, -2)}, "pad": "${padding}"}`;
    expect(importThemeJson(big).ok).toBe(false);
  });

  it("rejects schemas with insufficient contrast", () => {
    const raw = exportThemeJson({
      ...BASE_THEME,
      colors: { ...LIGHT_COLORS, text: "#EEEEEE" },
    });
    const result = importThemeJson(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/Contraste/);
  });

  it("resolves partial configs using defaults", () => {
    const resolved = resolveTheme({
      schemaVersion: 1,
      name: "Parcial",
      mode: "light",
      density: "compact",
      colors: { primary: "#1F4FD8" },
    });
    expect(resolved.colors.canvas).toBe(LIGHT_COLORS.canvas);
    expect(resolved.radius.control).toBe(10);
  });
});
