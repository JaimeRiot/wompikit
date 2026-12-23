"use client";

import { useEffect, useState } from "react";
import { AppearanceEditor } from "./AppearanceEditor";
import { DevModeBadge } from "./DevModeBadge";
import { BookOpenIcon, GitHubIcon, ZapIcon } from "./icons";
import { LabPanel } from "./LabPanel";

type Surface = "playground" | "lab" | "appearance";

const SURFACES: Array<{ key: Surface; label: string }> = [
  { key: "playground", label: "Playground" },
  { key: "lab", label: "Integration Lab SV" },
  { key: "appearance", label: "Apariencia" },
];

/**
 * Shell for the three WompiKit test surfaces. Each surface stays mounted and is
 * only hidden, so changing appearance or visiting the Lab never resets the
 * checkout, credentials or test inputs (§18.5, §24.3).
 */
export function PlaygroundShell({
  children,
  docsUrl,
  repoUrl,
}: {
  children: React.ReactNode;
  docsUrl: string;
  repoUrl: string;
}) {
  const [surface, setSurface] = useState<Surface>("playground");

  useEffect(() => {
    const applyHash = () => {
      const fromHash = window.location.hash.replace("#", "");
      if (fromHash === "lab" || fromHash === "appearance") setSurface(fromHash);
      if (fromHash === "" || fromHash === "playground") setSurface("playground");
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  const select = (next: Surface) => {
    setSurface(next);
    window.history.replaceState(null, "", next === "playground" ? "#" : `#${next}`);
  };

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <a
            href="/"
            className="brand"
            onClick={(event) => {
              event.preventDefault();
              select("playground");
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              <ZapIcon size={15} />
            </span>
            <span className="brand-name">WompiKit</span>
            <span className="brand-tag">Playground</span>
          </a>

          <nav className="surface-nav" aria-label="Superficies de WompiKit">
            {SURFACES.map((item) => (
              <button
                key={item.key}
                type="button"
                className="surface-tab"
                aria-current={surface === item.key ? "page" : undefined}
                onClick={() => select(item.key)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            <a
              className="header-link"
              href={docsUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Documentación"
            >
              <BookOpenIcon size={15} />
              <span className="header-link-label">Documentación</span>
            </a>
            <a
              className="header-link"
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Repositorio en GitHub"
            >
              <GitHubIcon size={15} />
              <span className="header-link-label">GitHub</span>
            </a>
            <DevModeBadge />
          </div>
        </div>
      </header>

      <main className="app-main">
        <div className="surface" hidden={surface !== "playground"}>
          {children}
        </div>
        <div className="surface" hidden={surface !== "lab"}>
          <LabPanel active={surface === "lab"} />
        </div>
        <div className="surface" hidden={surface !== "appearance"}>
          <AppearanceEditor />
        </div>
      </main>
    </>
  );
}
