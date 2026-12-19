import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import { CloudShell } from "../components/CloudShell";
import { DemoBanner } from "../components/DemoBanner";
import { CloudProvider } from "../context/CloudContext";

const archivo = Archivo({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-archivo",
});

export const metadata: Metadata = {
  title: "WompiKit Cloud — Panel de demostración",
  description:
    "Panel de demostración para comercios de Wompi. Usa datos de ejemplo y no está conectado a un servicio real.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={archivo.variable}>
        <CloudProvider>
          <DemoBanner />
          <CloudShell>{children}</CloudShell>
        </CloudProvider>
      </body>
    </html>
  );
}
