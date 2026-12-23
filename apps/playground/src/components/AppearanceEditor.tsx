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
import { AlertTriangleIcon, CheckCircleIcon, CopyIcon, FlaskIcon } from "./icons";

const STORAGE_KEY = "wompikit.appearance.v1";
const PREVIEW_WIDTHS = [320, 390, 768, 1024, 1440] as const;
const PREVIEW_STATES = [
  { key: "normal", label: "Normal" },
  { key: "loading", label: "Cargando" },
  { key: "error", label: "Error" },
  { key: "success", label: "Éxito" },
  { key: "disabled", label: "Deshabilitado" },
] as const;
const COLOR_FIELDS: Array<{ key: keyof ThemeColors; label: string; token: string }> = [
  { key: "primary", label: "Primario", token: "--wk-primary" },
  { key: "accent", label: "Acento", token: "--wk-accent" },
  { key: "surface", label: "Superficie", token: "--wk-surface" },
  { key: "canvas", label: "Fondo", token: "--wk-canvas" },
  { key: "text", label: "Texto", token: "--wk-text" },
  { key: "border", label: "Borde", token: "--wk-border" },
  { key: "success", label: "Éxito", token: "--wk-success" },
  { key: "warning", label: "Advertencia", token: "--wk-warning" },
  { key: "danger", label: "Peligro", token: "--wk-danger" },
];

type PreviewState = (typeof PREVIEW_STATES)[number]["key"];

const HIGH_CONTRAST_DARK_COLORS: ThemeColors = {
  ...DARK_COLORS,
  primary: "#C7DAFF",
  accent: "#7DE8FF",
  surface: "#050A14",
  canvas: "#000000",
  text: "#FFFFFF",
  border: "#8FB2E6",
  success: "#7DF0BE",
  warning: "#D9CCFF",
  danger: "#FF9AAE",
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
  const [message, setMessage] = useState("");
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (window.matchMedia("(max-width: 599px)").matches) {
      setPreviewWidth(320);
    }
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
      setConfirmRestore(false);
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
      setMessage("Guardado en este navegador. Solo se conserva la apariencia.");
    } catch {
      setMessage("Almacenamiento local no disponible; el tema sigue activo en memoria.");
    }
  };

  const restore = () => {
    if (!confirmRestore) {
      setConfirmRestore(true);
      setMessage("Pulsa otra vez para volver a Base (claro, 10/16 px, sin cambios guardados).");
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
    setMessage("Restaurado a Base.");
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
    setMessage(`Tema «${result.config.name}» importado con contraste AA verificado.`);
  };

  const exportJson = () =>
    download(exportThemeJson(theme), "wompikit-theme.json", "application/json");
  const exportCss = () => download(themeToCss(theme), "wompikit-theme.css", "text/css");

  const copyCss = async () => {
    try {
      await navigator.clipboard.writeText(themeToCss(theme));
      setMessage("Variables CSS --wk-* copiadas al portapapeles.");
    } catch {
      setMessage("No se pudo copiar; usa «Descargar CSS».");
    }
  };

  const contrast = checkThemeContrast(theme);
  const accessible = isThemeAccessible(theme);
  const failed = contrast.filter((item) => !item.pass);
  const passed = contrast.length - failed.length;

  return (
    <div className="page appearance-page">
      <div className="page-head appearance-head">
        <div>
          <h1 className="page-title">Apariencia</h1>
          <p className="page-desc">
            Ajusta colores, tipografía y forma de los componentes. Solo cambia la presentación: no
            afecta importes, pagos ni firma de webhooks.
          </p>
        </div>
        <div className="appearance-actions">
          <span className={accessible ? "wk-badge wk-badge-success" : "wk-badge wk-badge-danger"}>
            {accessible ? <CheckCircleIcon size={13} /> : <AlertTriangleIcon size={13} />}
            AA {passed}/{contrast.length}
          </span>
          <div className="toolbar" role="toolbar" aria-label="Acciones de apariencia">
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={undo}
              disabled={past.length === 0}
            >
              Deshacer
            </button>
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={redo}
              disabled={future.length === 0}
            >
              Rehacer
            </button>
            <button className="btn btn-primary btn-sm" type="button" onClick={save}>
              Guardar
            </button>
            <button className="btn btn-secondary btn-sm" type="button" onClick={restore}>
              {confirmRestore ? "Confirmar" : "Restaurar"}
            </button>
          </div>
        </div>
      </div>

      <p className="status-line" role="status" aria-live="polite">
        {message || (dirty ? "Cambios sin guardar." : "Los cambios se aplican al instante.")}
      </p>

      <div className="appearance-layout">
        <aside className="controls-rail" aria-label="Controles de apariencia">
          <section className="control-section">
            <h2 className="control-title">Tema</h2>
            <fieldset className="segmented field-reset" aria-label="Modo de tema">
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
            </fieldset>
            <div className="preset-grid">
              {Object.entries(THEME_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  className="preset-btn"
                  onClick={() => commit(presetForMode(key, theme.mode))}
                >
                  <span className="preset-dots" aria-hidden="true">
                    <span style={{ background: preset.colors.primary }} />
                    <span style={{ background: preset.colors.accent }} />
                    <span style={{ background: preset.colors.surface }} />
                  </span>
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="control-section">
            <h2 className="control-title">Colores</h2>
            <div className="color-list">
              {COLOR_FIELDS.map(({ key, label, token }) => (
                <label key={key} className="color-field">
                  <input
                    type="color"
                    value={theme.colors[key]}
                    onChange={(e) =>
                      commit({ ...theme, colors: { ...theme.colors, [key]: e.target.value } })
                    }
                    aria-label={`Color ${label}`}
                    className="color-swatch"
                  />
                  <span className="color-field-label">
                    <span className="color-name">{label}</span>
                    <code className="color-token">{token}</code>
                  </span>
                  <input
                    className="input mono color-hex"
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
                </label>
              ))}
            </div>
          </section>

          <section className="control-section">
            <h2 className="control-title">Forma</h2>
            <label className="field">
              <span className="label-row">
                <span className="label">Radio de control</span>
                <span className="range-value">{theme.radius.control} px</span>
              </span>
              <input
                type="range"
                min={0}
                max={24}
                step={2}
                value={theme.radius.control}
                onChange={(e) =>
                  commit({
                    ...theme,
                    radius: { ...theme.radius, control: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label className="field">
              <span className="label-row">
                <span className="label">Radio de tarjeta</span>
                <span className="range-value">{theme.radius.card} px</span>
              </span>
              <input
                type="range"
                min={0}
                max={24}
                step={2}
                value={theme.radius.card}
                onChange={(e) =>
                  commit({
                    ...theme,
                    radius: { ...theme.radius, card: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label className="field">
              <span className="label">Densidad</span>
              <select
                className="select"
                value={theme.density}
                onChange={(e) =>
                  commit({ ...theme, density: e.target.value as ResolvedThemeConfig["density"] })
                }
              >
                <option value="comfortable">Cómoda (44 px de pulsación)</option>
                <option value="compact">Compacta</option>
              </select>
            </label>
          </section>

          <section className="control-section">
            <h2 className="control-title">Tipografía</h2>
            <label className="field">
              <span className="label">Familia</span>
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
                <option value="system">Sistema</option>
                <option value="inter">Inter (si está instalada)</option>
                <option value="archivo">Archivo (si está instalada)</option>
                <option value="mono">Monoespaciada</option>
              </select>
            </label>
            <label className="field">
              <span className="label">Escala</span>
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
          </section>

          <section className="control-section">
            <h2 className="control-title">Componentes</h2>
            <div className="control-grid">
              <label className="field">
                <span className="label">Botones</span>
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
                <span className="label">Inputs</span>
                <select
                  className="select"
                  value={theme.components.input}
                  onChange={(e) =>
                    commit({
                      ...theme,
                      components: {
                        ...theme.components,
                        input: e.target.value as ResolvedThemeConfig["components"]["input"],
                      },
                    })
                  }
                >
                  <option value="outlined">Contorneado</option>
                  <option value="filled">Relleno</option>
                </select>
              </label>
              <label className="field">
                <span className="label">Tarjetas</span>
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
              <label className="field">
                <span className="label">Insignias</span>
                <select
                  className="select"
                  value={theme.components.badge}
                  onChange={(e) =>
                    commit({
                      ...theme,
                      components: {
                        ...theme.components,
                        badge: e.target.value as ResolvedThemeConfig["components"]["badge"],
                      },
                    })
                  }
                >
                  <option value="pill">Píldora</option>
                  <option value="square">Cuadrada</option>
                </select>
              </label>
            </div>
          </section>

          <section className="control-section">
            <h2 className="control-title">Archivo</h2>
            <p className="helper">
              Exporta o importa un <code>ThemeConfig</code> v1. Límite de 64 KB; se rechaza HTML,
              CSS externo o paletas sin contraste AA.
            </p>
            <div className="inline-actions">
              <button className="btn btn-secondary btn-sm" type="button" onClick={copyCss}>
                <CopyIcon size={14} />
                Copiar CSS
              </button>
              <button className="btn btn-secondary btn-sm" type="button" onClick={exportCss}>
                Descargar CSS
              </button>
              <button className="btn btn-secondary btn-sm" type="button" onClick={exportJson}>
                Descargar JSON
              </button>
              <button
                className="btn btn-secondary btn-sm"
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
          </section>

          <section className="control-section">
            <details className="details">
              <summary>
                <span>Contraste WCAG AA</span>
                <span
                  className={accessible ? "wk-badge wk-badge-success" : "wk-badge wk-badge-danger"}
                >
                  {passed}/{contrast.length}
                </span>
              </summary>
              <ul className="contrast-list">
                {contrast.map((item) => (
                  <li key={item.pair} className={item.pass ? "is-pass" : "is-fail"}>
                    <span>{item.pair}</span>
                    <code>
                      {item.ratio.toFixed(2)}:1 / {item.required}:1
                    </code>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </aside>

        <section className="panel preview-panel" aria-label="Vista previa">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Vista previa</h2>
              <p className="panel-desc">
                Componentes aislados con datos ficticios. No se envía nada a Wompi.
              </p>
            </div>
          </div>

          <div className="preview-toolbar">
            <div className="preview-control">
              <span className="label">Ancho</span>
              <fieldset className="segmented field-reset" aria-label="Ancho de la vista previa">
                {PREVIEW_WIDTHS.map((width) => (
                  <button
                    key={width}
                    type="button"
                    className="segmented-btn"
                    aria-pressed={previewWidth === width}
                    onClick={() => setPreviewWidth(width)}
                  >
                    {width}
                  </button>
                ))}
              </fieldset>
            </div>
            <div className="preview-control">
              <span className="label">Estado</span>
              <fieldset className="segmented field-reset" aria-label="Estado de la vista previa">
                {PREVIEW_STATES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="segmented-btn"
                    aria-pressed={previewState === item.key}
                    onClick={() => setPreviewState(item.key)}
                  >
                    {item.label}
                  </button>
                ))}
              </fieldset>
            </div>
          </div>

          <div className="preview-stage">
            <div className="preview-frame" style={{ width: `${previewWidth}px` }}>
              <div
                className="preview-canvas"
                data-wk-theme={effectiveMode(theme.mode)}
                data-wk-density={theme.density}
                data-wk-scale={theme.typography.scale}
                style={{
                  ...themeToCssVars(theme),
                  colorScheme: effectiveMode(theme.mode),
                  background: "var(--wk-canvas)",
                  color: "var(--wk-text)",
                  fontFamily: "var(--wk-font-sans)",
                  borderRadius: "var(--wk-radius-card)",
                  padding: 16,
                  minWidth: 0,
                }}
              >
                <div className="wk-simulation-banner" style={{ marginBottom: 12 }}>
                  <FlaskIcon size={14} />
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
                    <span className="wk-stat-context">Sin cargo real</span>
                  </div>
                </div>
                <div className="wk-card">
                  <label className="wk-field" style={{ marginBottom: 12 }}>
                    <span className="wk-label">Correo del cliente</span>
                    <input
                      className="wk-input"
                      type="email"
                      defaultValue="cliente@example.invalid"
                    />
                    <span className="wk-help">No se envía ningún dato a Wompi.</span>
                  </label>
                  <div className="preview-actions">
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
                      <AlertTriangleIcon size={15} />
                      <span>Error de ejemplo: revisa el campo y vuelve a intentar.</span>
                    </div>
                  )}
                  {previewState === "success" && (
                    <div className="wk-alert wk-alert-success" style={{ marginTop: 12 }}>
                      <CheckCircleIcon size={15} />
                      <span>Confirmación simulada con referencia LAB-EXAMPLE-0001.</span>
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

          <p className="helper">
            Ancho seleccionado: {previewWidth} px. Desplaza horizontalmente si la vista previa
            supera el espacio disponible.
          </p>
        </section>
      </div>
    </div>
  );
}
