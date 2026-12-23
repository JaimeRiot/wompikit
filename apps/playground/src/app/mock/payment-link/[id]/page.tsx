import Link from "next/link";
import { InfoIcon } from "../../../../components/icons";

/**
 * Local mock of a Wompi payment link, served by the playground itself.
 * It keeps the playground navigable without credentials and never contacts Wompi.
 */
export default async function MockPaymentLinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vista?: string }>;
}) {
  const { id } = await params;
  const { vista } = await searchParams;
  const isQrView = vista === "qr";

  return (
    <div className="mock-page">
      <div className="mock-banner" role="note">
        <InfoIcon size={16} />
        <span>Simulación local del playground. Este enlace no es de Wompi.</span>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">
              {isQrView ? "Código QR simulado" : "Enlace de pago simulado"}
            </h1>
            <p className="panel-desc">
              Esta página la genera el propio playground cuando no hay credenciales configuradas. No
              se realizó ninguna llamada a la API de Wompi.
            </p>
          </div>
        </div>

        <dl className="kv">
          <dt>Identificador</dt>
          <dd className="mono">{id}</dd>
          <dt>Origen</dt>
          <dd>Simulación local del playground</dd>
        </dl>

        <div className="callout">
          <InfoIcon size={16} />
          <p>
            Para generar enlaces reales, configura <code>WOMPI_CLIENT_ID</code> y{" "}
            <code>WOMPI_CLIENT_SECRET</code> en el playground. El modo de desarrollo de Wompi se
            activa por negocio en su panel, no con un servidor distinto.
          </p>
        </div>

        <div className="inline-actions">
          <Link href="/" className="btn btn-secondary">
            Volver al playground
          </Link>
        </div>
      </div>
    </div>
  );
}
