import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import type React from "react";
import "./globals.css";
import { PlaygroundShell } from "../components/PlaygroundShell";

const archivo = Archivo({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-archivo",
});

const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL ?? "http://localhost:4321/es/";
const REPO_URL = "https://github.com/JaimeRiot/wompikit";

export const metadata: Metadata = {
  title: "WompiKit Playground — Pruebas de integración",
  description:
    "Entorno de prueba para los componentes de WompiKit: pago guiado, enlaces de pago, tokenización, notificaciones y 3D Secure.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={archivo.variable}>
        <PlaygroundShell docsUrl={DOCS_URL} repoUrl={REPO_URL}>
          {children}
        </PlaygroundShell>
      </body>
    </html>
  );
}
