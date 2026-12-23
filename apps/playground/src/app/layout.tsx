import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import type React from "react";
import "./globals.css";

import { DevModeBadge } from "../components/DevModeBadge";
import { ExternalLinkIcon, ZapIcon } from "../components/icons";
import { SurfaceSwitcher } from "../components/SurfaceSwitcher";

const archivo = Archivo({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-archivo",
});

const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL ?? "http://localhost:4321/es/";
const REPO_URL = "https://github.com/JaimeRiot/wompikit";

export const metadata: Metadata = {
  title: "WompiKit Playground — Entorno de prueba",
  description:
    "Entorno de prueba para los componentes de WompiKit: pago guiado, enlaces de pago, tokenización, notificaciones y 3D Secure.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={archivo.variable}>
        <header className="playground-nav">
          <a href="/" className="nav-brand">
            <span className="brand-mark" aria-hidden="true">
              <ZapIcon size={18} />
            </span>
            <span>WompiKit</span>
            <span className="nav-tag">Playground</span>
          </a>
          <nav className="nav-links" aria-label="Enlaces externos">
            <a href={DOCS_URL} target="_blank" rel="noreferrer">
              <span>Documentación</span>
              <ExternalLinkIcon size={13} />
            </a>
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              <span>GitHub</span>
              <ExternalLinkIcon size={13} />
            </a>
            <DevModeBadge />
          </nav>
        </header>
        <main>
          <SurfaceSwitcher>{children}</SurfaceSwitcher>
        </main>
      </body>
    </html>
  );
}
