import Link from "next/link";
import { InfoIcon } from "../../../../components/icons";

/**
 * Local mock of a Wompi payment link, served by the playground itself.
 * It keeps the playground navigable without credentials and never contacts Wompi.
 */
export default function MockPaymentLinkPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { vista?: string };
}) {
  const isQrView = searchParams.vista === "qr";

  return (
    <div className="mock-page">
      <div className="mock-banner" role="note">
        <InfoIcon size={16} />
        <span>Simulación local del playground. Este enlace no es de Wompi.</span>
      </div>

      <div className="panel-card">
        <div className="panel-heading">
          <h1 className="panel-title" style={{ fontSize: "1.25rem" }}>
            {isQrView ? "Código QR simulado" : "Enlace de pago simulado"}
          </h1>
          <p className="panel-subtitle">
            Esta página la genera el propio playground cuando no hay credenciales configuradas. No
            se realizó ninguna llamada a la API de Wompi.
          </p>
        </div>

        <dl className="kv-list">
          <div className="kv-row">
            <dt>Identificador</dt>
            <dd className="mono">{params.id}</dd>
          </div>
          <div className="kv-row">
            <dt>Origen</dt>
            <dd>Simulación local del playground</dd>
          </div>
        </dl>

        <div className="notice notice-info" style={{ marginTop: "1.25rem" }}>
          <p>
            Para generar enlaces reales, configura <code>WOMPI_CLIENT_ID</code> y{" "}
            <code>WOMPI_CLIENT_SECRET</code> en el playground. El modo de desarrollo de Wompi se
            activa por negocio en su panel, no con un servidor distinto.
          </p>
        </div>

        <div className="inline-actions">
          <Link href="/" className="btn btn-outline">
            Volver al playground
          </Link>
        </div>
      </div>
    </div>
  );
}
