import { createWompiClient } from "@wompikit/core";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Wompi has no sandbox host: a merchant in development mode hits the same
 * `https://api.wompi.sv` endpoints and the response flags (`estaProductivo`)
 * tell you which mode produced the link. When no real credentials are
 * configured we serve a LOCAL mock of this playground instead of inventing a
 * `*.wompi.sv` sandbox URL.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { monto, nombre, descripcion } = body;

    if (!monto || Number(monto) <= 0) {
      return NextResponse.json({ error: "El monto debe ser mayor que cero." }, { status: 400 });
    }

    const clientId = process.env.WOMPI_CLIENT_ID;
    const clientSecret = process.env.WOMPI_CLIENT_SECRET;

    if (clientId && clientSecret && clientId !== "tu_client_id_aqui") {
      const client = createWompiClient({
        clientId,
        clientSecret,
        region: "sv",
      });

      const link = await client.paymentLinks.create({
        identificadorEnlaceComercio: `demo-${Date.now()}`,
        monto: Number(monto),
        nombreProducto: nombre || "Enlace de Pago Playground",
        infoProducto: {
          descripcionProducto: descripcion || "Generado desde WompiKit Playground",
        },
      });

      return NextResponse.json({
        success: true,
        // urlEnlace is the real URL returned by Wompi for this link. The create
        // endpoint returns only identifiers and URLs, so display fields come
        // from the request body.
        link: {
          ...link,
          idEnlace: String(link.idEnlace),
          monto: Number(monto),
          nombre: nombre || "Enlace de Pago Playground",
        },
      });
    }

    // Local mock: no Wompi host is contacted and no fake *.wompi.sv URL is
    // fabricated. Every URL points back to this playground so the mock flow
    // stays navigable.
    const origin = req.nextUrl.origin;
    const mockId = `mock_link_${Math.random().toString(36).substring(2, 10)}`;
    const mockUrl = `${origin}/mock/payment-link/${mockId}`;

    return NextResponse.json({
      success: true,
      link: {
        idEnlace: mockId,
        urlEnlace: mockUrl,
        urlEnlaceLargo: mockUrl,
        urlQrCodeEnlace: `${mockUrl}?vista=qr`,
        monto: Number(monto),
        nombre: nombre || "Enlace de Pago Demo",
        nombreProducto: nombre || "Enlace de Pago Demo",
        descripcionProducto: descripcion || "Generado por el mock local del playground",
        estaProductivo: false,
        fechaCreacion: new Date().toISOString(),
      },
      isMock: true,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "No se pudo generar el enlace.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
