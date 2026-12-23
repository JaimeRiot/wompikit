"use client";

import { useEffect, useState } from "react";
import { AppearanceEditor } from "./AppearanceEditor";
import { LabPanel } from "./LabPanel";

type Surface = "playground" | "lab" | "appearance";

const SURFACES: Array<{ key: Surface; label: string }> = [
  { key: "playground", label: "Playground" },
  { key: "lab", label: "Integration Lab SV" },
  { key: "appearance", label: "Apariencia" },
];

/**
 * Switches the visible surface without touching any payment state, credentials
 * or SDK logic. Changing appearance never re-runs a charge (§18.5, §24.3).
 */
export function SurfaceSwitcher({ children }: { children: React.ReactNode }) {
  const [surface, setSurface] = useState<Surface>("playground");

  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "");
    if (fromHash === "lab" || fromHash === "appearance") setSurface(fromHash);
  }, []);

  const select = (next: Surface) => {
    setSurface(next);
    window.history.replaceState(null, "", next === "playground" ? "#" : `#${next}`);
  };

  return (
    <>
      <div className="surface-switcher" role="tablist" aria-label="Superficies de WompiKit">
        {SURFACES.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={surface === item.key}
            className="tab-btn"
            onClick={() => select(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={surface}>
        {surface === "playground" && children}
        {surface === "lab" && <LabPanel />}
        {surface === "appearance" && <AppearanceEditor />}
      </div>
    </>
  );
}
