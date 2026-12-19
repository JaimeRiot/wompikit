import { createWompiClient } from "@wompikit/core";
import { NextResponse } from "next/server";

/**
 * Reports the playground's Wompi mode.
 *
 * Wompi has no sandbox host and no sandbox credentials: development mode is a
 * per-business toggle in the merchant panel, so the only trustworthy source is
 * the `estaProductivo` flag of a real API response (`GET /Aplicativo`). When no
 * credentials are configured we say so instead of guessing.
 */
// The mode must be read per request: caching it would freeze the flag at build time.
export const dynamic = "force-dynamic";

export async function GET() {
  const clientId = process.env.WOMPI_CLIENT_ID;
  const clientSecret = process.env.WOMPI_CLIENT_SECRET;

  if (!clientId || !clientSecret || clientId === "tu_client_id_aqui") {
    return NextResponse.json({
      mode: "sin-credenciales",
      source: null,
      isMock: true,
      label: "Sin credenciales · simulación local",
    });
  }

  try {
    const client = createWompiClient({ clientId, clientSecret, region: "sv" });
    const aplicativo = await client.business.get();

    return NextResponse.json({
      mode: aplicativo.estaProductivo ? "produccion" : "desarrollo",
      source: "Aplicativo.estaProductivo",
      isMock: false,
      label: aplicativo.estaProductivo ? "Producción" : "Modo desarrollo",
    });
  } catch (err: unknown) {
    return NextResponse.json({
      mode: "desconocido",
      source: null,
      isMock: false,
      label: "Modo desconocido",
      error: err instanceof Error ? err.message : "No se pudo consultar el aplicativo",
    });
  }
}
