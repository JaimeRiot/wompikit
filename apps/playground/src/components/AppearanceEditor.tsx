"use client";

import {
  BASE_THEME,
  checkThemeContrast,
  DARK_COLORS,
  exportThemeJson,
  importThemeJson,
  isThemeAccessible,
  LIGHT_COLORS,
  type ResolvedThemeConfig,
  resolveTheme,
  THEME_PRESETS,
  type ThemeColors,
  type ThemeConfig,
  themeToCss,
  themeToCssVars,
} from "@wompikit/theme";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "wompikit.appearance.v1";
const PREVIEW_WIDTHS = [320, 390, 768, 1024, 1440] as const;
const COLOR_FIELDS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: "primary", label: "Primario" },
  { key: "accent", label: "Acento" },
  { key: "surface", label: "Superficie" },
  { key: "canvas", label: "Fondo" },
  { key: "text", label: "Texto" },
  { key: "border", label: "Borde" },
  { key: "success", label: "Éxito" },
  { key: "warning", label: "Advertencia" },
  { key: "danger", label: "Peligro" },
];

type PreviewState = "normal" | "loading" | "error" | "success" | "disabled";

const HIGH_CONTRAST_DARK_COLORS: ThemeColors = {
  ...DARK_COLORS,
  primary: "#C7DAFF",
  accent: "#7DF0DC",
  surface: "#050A12",
  canvas: "#000000",
  text: "#FFFFFF",
  border: "#7FA3D9",
  success: "#7DF0BE",
  warning: "#FFE08A",
  danger: "#FF9AA6",
};

function effectiveMode(mode: ThemeConfig["mode"]): "light" | "dark" {
  if (mode === "system") {
    return typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return mode === "dark" ? "dark" : "light";
}

function paletteForMode(mode: ThemeConfig["mode"]): ThemeColors {
  return effectiveMode(mode) === "dark" ? DARK_COLORS : LIGHT_COLORS;
}

function presetForMode(key: string, mode: ThemeConfig["mode"]): ResolvedThemeConfig {
  const preset = THEME_PRESETS[key as keyof typeof THEME_PRESETS] ?? BASE_THEME;
  const colors =
    key === "high-contrast"
      ? effectiveMode(mode) === "dark"
        ? HIGH_CONTRAST_DARK_COLORS
        : preset.colors
      : paletteForMode(mode);
  return resolveTheme({ ...preset, mode, colors });
}

function applyToDocument(config: ResolvedThemeConfig): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-wk-theme", effectiveMode(config.mode));
  root.setAttribute("data-wk-density", config.density);
  root.setAttribute("data-wk-scale", config.typography.scale);
  for (const [key, value] of Object.entries(themeToCssVars(config))) {
    root.style.setProperty(key, value);
  }
}

function clearDocumentOverrides(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.removeAttribute("data-wk-theme");
  root.removeAttribute("data-wk-density");
  root.removeAttribute("data-wk-scale");
  for (const key of Object.keys(themeToCssVars(BASE_THEME))) {
    root.style.removeProperty(key);
  }
}

export function AppearanceEditor() {
  const [theme, setTheme] = useState<ResolvedThemeConfig>(BASE_THEME);
  const [past, setPast] = useState<ResolvedThemeConfig[]>([]);
  const [future, setFuture] = useState<ResolvedThemeConfig[]>([]);
  const [previewWidth, setPreviewWidth] = useState<(typeof PREVIEW_WIDTHS)[number]>(768);
  const [previewState, setPreviewState] = useState<PreviewState>("normal");
  const [message, setMessage] = useState<string>("");
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const result = importThemeJson(raw);
        if (result.ok) {
          setTheme(result.config);
          applyToDocument(result.config);
        }
      }
    } catch {
      // Private mode or storage disabled: keep temporary in-memory theme.
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const result = importThemeJson(raw);
          if (result.ok && result.config.mode === "system") {
            const synced = resolveTheme({
              ...result.config,
              colors: paletteForMode("system"),
            });
            setTheme(synced);
            applyToDocument(synced);
          }
        }
      } catch {
        // ignore
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const commit = (next: ThemeConfig) => {
    try {
      const resolved = resolveTheme(next);
      setPast((prev) => [...prev.slice(-19), theme]);
      setFuture([]);
      setTheme(resolved);
      setDirty(true);
      setMessage("");
      applyToDocument(resolved);
    } catch {
      setMessage("Configuración inválida; no se aplicó el cambio.");
    }
  };

  const undo = () => {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [theme, ...prev].slice(0, 20));
    setTheme(previous);
    applyToDocument(previous);
    setMessage("Cambio deshecho.");
  };

  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [...prev.slice(-19), theme]);
    setTheme(next);
    applyToDocument(next);
    setMessage("Cambio rehecho.");
  };

  const save = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, exportThemeJson(theme));
      setDirty(false);
      setMessage("Tema guardado en este navegador (solo apariencia).");
    } catch {
      setMessage("El almacenamiento local no está disponible; el tema permanece en memoria.");
    }
  };

  const restore = () => {
    if (!confirmRestore) {
      setConfirmRestore(true);
      setMessage("Confirma restaurar los valores por defecto.");
      return;
    }
    setPast((prev) => [...prev.slice(-19), theme]);
    setFuture([]);
    setTheme(BASE_THEME);
    setDirty(false);
    setConfirmRestore(false);
    clearDocumentOverrides();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setMessage("Valores por defecto restaurados.");
  };

  const download = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 64 * 1024) {
      setMessage("Importación rechazada: el archivo supera 64 KB.");
      return;
    }
    const text = await file.text();
    const result = importThemeJson(text);
    if (!result.ok) {
      setMessage(`Importación rechazada: ${result.error}`);
      return;
    }
    commit(result.config);
    setMessage(`Tema «${result.config.name}» importado con contraste WCAG AA verificado.`);
  };

  const exportJson = () =>
    download(exportThemeJson(theme), "wompikit-theme.json", "application/json");
  const exportCss = () => download(themeToCss(theme), "wompikit-theme.css", "text/css");

  const copyCss = async () => {
    try {
      await navigator.clipboard.writeText(themeToCss(theme));
      setMessage("Variables CSS copiadas al portapapeles.");
    } catch {
      setMessage("No se pudo copiar; usa «Exportar CSS».");
    }
  };

  const contrast = checkThemeContrast(theme);
  const accessible = isThemeAccessible(theme);
  const failed = contrast.filter((item) => !item.pass);

  return (
    <div className="appearance-editor">
      <div
        className="appearance-toolbar wk-card"
        role="toolbar"
        aria-label="Acciones de apariencia"
      >
        <div>
          <strong>Apariencia</strong>
          <span className="wk-help" style={{ marginLeft: 8 }}>
            Solo presentación: no afecta importes, pagos ni firma de webhooks.
          </span>
        </div>
        <div className="inline-row">
          <button
            className="btn btn-secondary"
            type="button"
            onClick={undo}
            disabled={past.length === 0}
          >
            Deshacer
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={redo}
            disabled={future.length === 0}
          >
            Rehacer
          </button>
          <button className="btn btn-secondary" type="button" onClick={save}>
            Guardar
          </button>
          <button className="btn btn-secondary" type="button" onClick={restore}>
            {confirmRestore ? "Confirmar restaurar" : "Restaurar"}
          </button>
          <button className="btn btn-secondary" type="button" onClick={copyCss}>
            Copiar CSS
          </button>
          <button className="btn btn-secondary" type="button" onClick={exportCss}>
            Exportar CSS
          </button>
          <button className="btn btn-secondary" type="button" onClick={exportJson}>
            Exportar JSON
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => fileRef.current?.click()}
          >
            Importar JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={onImport}
            style={{ display: "none" }}
            aria-label="Importar tema JSON"
          />
        </div>
      </div>

      <div
        className="wk-alert wk-alert-warning"
        role="status"
        aria-live="polite"
        style={{ marginTop: 12 }}
      >
        <span>
          {dirty ? "Cambios sin guardar. " : ""}
          {message || "Ajusta tokens y observa la vista previa en tiempo real."}
        </span>
      </div>

      <div className="appearance-layout">
        <div className="appearance-controls wk-card">
          <fieldset className="field-reset">
            <legend className="field-label">Presets</legend>
            <div className="inline-row">
              {Object.entries(THEME_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => commit(presetForMode(key, theme.mode))}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field-reset">
            <legend className="field-label">Tema</legend>
            <div className="inline-row">
              {(["light", "dark", "system"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="segmented-btn"
                  aria-pressed={theme.mode === mode}
                  onClick={() => commit({ ...theme, mode, colors: paletteForMode(mode) })}
                >
                  {mode === "light" ? "Claro" : mode === "dark" ? "Oscuro" : "Sistema"}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field-reset">
            <legend className="field-label">Colores (HEX)</legend>
            <div className="appearance-colors">
              {COLOR_FIELDS.map(({ key, label }) => (
                <label key={key} className="field">
                  <span className="field-label">{label}</span>
                  <span className="inline-row">
                    <input
                      type="color"
                      value={theme.colors[key]}
                      onChange={(e) =>
                        commit({ ...theme, colors: { ...theme.colors, [key]: e.target.value } })
                      }
                      aria-label={`Color ${label}`}
                      style={{
                        width: 44,
                        height: 44,
                        padding: 2,
                        border: "1px solid var(--wk-border)",
                        borderRadius: 8,
                      }}
                    />
                    <input
                      className="input mono"
                      type="text"
                      value={theme.colors[key]}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (/^#[0-9a-fA-F]{6}$/.test(value)) {
                          commit({
                            ...theme,
                            colors: { ...theme.colors, [key]: value.toUpperCase() },
                          });
                        }
                      }}
                      aria-label={`Valor HEX de ${label}`}
                    />
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="field-reset">
            <legend className="field-label">Forma y densidad</legend>
            <label className="field">
              <span className="field-label">Radio de control ({theme.radius.control} px)</span>
              <input
                type="range"
                min={0}
                max={24}
                step={2}
                value={theme.radius.control}
                onChange={(e) =>
                  commit({ ...theme, radius: { ...theme.radius, control: Number(e.target.value) } })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Radio de tarjeta ({theme.radius.card} px)</span>
              <input
                type="range"
                min={0}
                max={24}
                step={2}
                value={theme.radius.card}
                onChange={(e) =>
                  commit({ ...theme, radius: { ...theme.radius, card: Number(e.target.value) } })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Densidad</span>
              <select
                className="select"
                value={theme.density}
                onChange={(e) =>
                  commit({ ...theme, density: e.target.value as ResolvedThemeConfig["density"] })
                }
              >
                <option value="comfortable">Cómoda</option>
                <option value="compact">Compacta</option>
              </select>
            </label>
          </fieldset>

          <fieldset className="field-reset">
            <legend className="field-label">Tipografía y componentes</legend>
            <label className="field">
              <span className="field-label">Familia</span>
              <select
                className="select"
                value={theme.typography.family}
                onChange={(e) =>
                  commit({
                    ...theme,
                    typography: {
                      ...theme.typography,
                      family: e.target.value as ResolvedThemeConfig["typography"]["family"],
                    },
                  })
                }
              >
                <option value="system">Sistema (sin descargas)</option>
                <option value="inter">Inter (si está disponible)</option>
                <option value="archivo">Archivo (si está disponible)</option>
                <option value="mono">Monoespaciada</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Escala</span>
              <select
                className="select"
                value={theme.typography.scale}
                onChange={(e) =>
                  commit({
                    ...theme,
                    typography: {
                      ...theme.typography,
                      scale: e.target.value as ResolvedThemeConfig["typography"]["scale"],
                    },
                  })
                }
              >
                <option value="compact">Compacta</option>
                <option value="normal">Normal</option>
                <option value="comfortable">Amplia</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Botones</span>
              <select
                className="select"
                value={theme.components.button}
                onChange={(e) =>
                  commit({
                    ...theme,
                    components: {
                      ...theme.components,
                      button: e.target.value as ResolvedThemeConfig["components"]["button"],
                    },
                  })
                }
              >
                <option value="solid">Sólido</option>
                <option value="soft">Suave</option>
                <option value="outline">Contorno</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Tarjetas</span>
              <select
                className="select"
                value={theme.components.card}
                onChange={(e) =>
                  commit({
                    ...theme,
                    components: {
                      ...theme.components,
                      card: e.target.value as ResolvedThemeConfig["components"]["card"],
                    },
                  })
                }
              >
                <option value="elevated">Elevada</option>
                <option value="outlined">Contorneada</option>
                <option value="flat">Plana</option>
              </select>
            </label>
          </fieldset>

          <div className={accessible ? "wk-alert wk-alert-success" : "wk-alert wk-alert-danger"}>
            {accessible
              ? `Contraste WCAG AA verificado (${contrast.length} pares).`
              : `Contraste insuficiente: ${failed.map((c) => c.pair).join(", ")}.`}
          </div>
        </div>

        <div className="appearance-preview">
          <div className="inline-row" style={{ marginBottom: 12 }}>
            <span className="field-label">Ancho de vista previa:</span>
            {PREVIEW_WIDTHS.map((width) => (
              <button
                key={width}
                type="button"
                className="segmented-btn"
                aria-pressed={previewWidth === width}
                onClick={() => setPreviewWidth(width)}
              >
                {width} px
              </button>
            ))}
          </div>
          <div className="inline-row" style={{ marginBottom: 12 }}>
            <span className="field-label">Estado:</span>
            {(["normal", "loading", "error", "success", "disabled"] as const).map((state) => (
              <button
                key={state}
                type="button"
                className="segmented-btn"
                aria-pressed={previewState === state}
                onClick={() => setPreviewState(state)}
              >
                {state}
              </button>
            ))}
          </div>

          <div className="preview-frame" style={{ maxWidth: previewWidth + 26, overflowX: "auto" }}>
            <div
              className="preview-canvas"
              data-wk-theme={effectiveMode(theme.mode)}
              data-wk-density={theme.density}
              data-wk-scale={theme.typography.scale}
              style={{
                ...themeToCssVars(theme),
                background: "var(--wk-canvas)",
                color: "var(--wk-text)",
                fontFamily: "var(--wk-font-sans)",
                borderRadius: "var(--wk-radius-card)",
                padding: 16,
                minWidth: 0,
              }}
            >
              <div className="wk-simulation-banner" style={{ marginBottom: 12 }}>
                SIMULACIÓN — No mueve dinero real
              </div>
              <div className="wk-grid wk-grid-2" style={{ marginBottom: 12 }}>
                <div className="wk-card wk-stat">
                  <span className="wk-stat-label">Monto de ejemplo</span>
                  <span className="wk-stat-value">$25.50 USD</span>
                  <span className="wk-stat-context">Datos de ejemplo</span>
                </div>
                <div className="wk-card wk-stat">
                  <span className="wk-stat-label">Estado</span>
                  <span className="wk-badge wk-badge-success" style={{ justifySelf: "start" }}>
                    Aprobado (simulado)
                  </span>
                </div>
              </div>
              <div className="wk-card">
                <label className="wk-field" style={{ marginBottom: 12 }}>
                  <span className="wk-label">Correo del cliente</span>
                  <input className="wk-input" type="email" defaultValue="cliente@example.invalid" />
                  <span className="wk-help">No se envía ningún dato a Wompi.</span>
                </label>
                <div className="inline-row">
                  <button
                    className="wk-btn wk-btn-primary"
                    type="button"
                    disabled={previewState === "disabled" || previewState === "loading"}
                  >
                    {previewState === "loading" ? "Procesando…" : "Acción principal"}
                  </button>
                  <button className="wk-btn wk-btn-secondary" type="button">
                    Secundario
                  </button>
                  <span className="wk-badge wk-badge-info">Etiqueta</span>
                </div>
                {previewState === "error" && (
                  <div className="wk-alert wk-alert-danger" style={{ marginTop: 12 }}>
                    Error de ejemplo: revisa el campo y vuelve a intentar.
                  </div>
                )}
                {previewState === "success" && (
                  <div className="wk-alert wk-alert-success" style={{ marginTop: 12 }}>
                    Confirmación simulada con referencia LAB-EXAMPLE-0001.
                  </div>
                )}
                {previewState === "loading" && (
                  <div style={{ marginTop: 12 }}>
                    <span className="wk-skeleton" style={{ height: 16, width: "70%" }} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
