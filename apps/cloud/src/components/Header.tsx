"use client";

import type { WompiRegion } from "@wompikit/types";
import Link from "next/link";
import { useCloud } from "../context/CloudContext";
import { GlobeIcon, PlusIcon } from "./icons";

const REGIONS: { id: WompiRegion; label: string; currency: string }[] = [
  { id: "sv", label: "El Salvador", currency: "USD" },
  { id: "gt", label: "Guatemala", currency: "GTQ" },
  { id: "pa", label: "Panamá", currency: "USD" },
];

interface HeaderProps {
  onOpenMenu: () => void;
}

export function Header({ onOpenMenu }: HeaderProps) {
  const { region, setRegion, environment, setEnvironment } = useCloud();

  return (
    <header className="cloud-header">
      <div className="header-group">
        <button
          type="button"
          className="menu-button"
          onClick={onOpenMenu}
          aria-label="Abrir menú de navegación"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M3 5h14M3 10h14M3 15h14"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <div className="header-group">
          <GlobeIcon size={16} style={{ color: "var(--text-muted)" }} />
          <select
            aria-label="Región"
            value={region}
            onChange={(e) => setRegion(e.target.value as WompiRegion)}
            className="form-select header-select"
          >
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label} ({r.currency})
              </option>
            ))}
          </select>
        </div>

        <fieldset className="env-toggle" aria-label="Entorno">
          <button
            type="button"
            aria-pressed={environment === "live"}
            onClick={() => setEnvironment("live")}
          >
            Producción
          </button>
          <button
            type="button"
            aria-pressed={environment === "test"}
            className={environment === "test" ? "is-test" : ""}
            onClick={() => setEnvironment("test")}
          >
            Prueba
          </button>
        </fieldset>
      </div>

      <div className="header-group">
        <span className="header-status" title="Datos de ejemplo: no hay un servicio conectado">
          <span className="status-dot" aria-hidden="true" />
          Datos de ejemplo
        </span>

        <Link href="/links" className="btn btn-wompi btn-sm header-cta">
          <PlusIcon size={14} />
          <span>Crear enlace</span>
        </Link>
      </div>
    </header>
  );
}
