"use client";

import { useEffect, useState } from "react";

interface DevModeState {
  mode: string;
  label: string;
  source: string | null;
}

const TONE: Record<string, string> = {
  produccion: "mode-badge mode-badge-success",
  desarrollo: "mode-badge mode-badge-warning",
  "sin-credenciales": "mode-badge mode-badge-neutral",
  desconocido: "mode-badge mode-badge-danger",
};

const SHORT_LABEL: Record<string, string> = {
  produccion: "Producción",
  desarrollo: "Desarrollo",
  "sin-credenciales": "Simulación local",
  desconocido: "Modo desconocido",
};

export function DevModeBadge() {
  const [state, setState] = useState<DevModeState | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/dev-mode")
      .then((res) => res.json())
      .then((data: DevModeState) => {
        if (!cancelled) setState(data);
      })
      .catch(() => {
        if (!cancelled) setState({ mode: "desconocido", label: "Modo desconocido", source: null });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const tone = TONE[state?.mode ?? "sin-credenciales"] ?? TONE.desconocido;
  const label = state ? (SHORT_LABEL[state.mode] ?? state.label) : "Consultando modo…";

  return (
    <span
      className={tone}
      title={
        state?.source
          ? `${state.label} · Modo leído desde el panel de Wompi`
          : state?.label
            ? `${state.label} · Configura WOMPI_CLIENT_ID y WOMPI_CLIENT_SECRET para consultar el modo real.`
            : "Configura WOMPI_CLIENT_ID y WOMPI_CLIENT_SECRET para consultar el modo real."
      }
    >
      <span className="status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
