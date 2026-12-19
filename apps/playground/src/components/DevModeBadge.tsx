"use client";

import { useEffect, useState } from "react";

interface DevModeState {
  mode: string;
  label: string;
  source: string | null;
}

const PALETTE: Record<string, { background: string; color: string }> = {
  produccion: { background: "#eefaf4", color: "#07543c" },
  desarrollo: { background: "#fff7e6", color: "#6b3f00" },
  "sin-credenciales": { background: "#eef2f0", color: "#465b6a" },
  desconocido: { background: "#fdf1ef", color: "#8a1c13" },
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

  const palette = PALETTE[state?.mode ?? "sin-credenciales"] ?? PALETTE.desconocido;

  return (
    <span
      title={
        state?.source
          ? "Modo leído desde el panel de Wompi"
          : "Configura WOMPI_CLIENT_ID y WOMPI_CLIENT_SECRET para consultar el modo real."
      }
      style={{
        fontSize: "0.76rem",
        padding: "0.25rem 0.55rem",
        borderRadius: "6px",
        backgroundColor: palette.background,
        color: palette.color,
        fontWeight: 650,
      }}
    >
      {state?.label ?? "Consultando modo…"}
    </span>
  );
}
