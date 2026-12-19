"use client";

/**
 * Local mock of a 3D Secure bank challenge, served by the playground itself.
 * It emulates the `WOMPI_3DS_COMPLETE` postMessage contract consumed by
 * `<WompiThreeDsChallenge />` and never contacts Wompi.
 */
export default function MockThreeDsPage() {
  const complete = (success: boolean) => {
    window.parent.postMessage({ type: "WOMPI_3DS_COMPLETE", success }, "*");
  };

  return (
    <div className="mock-page">
      <div className="mock-banner" role="note">
        Simulación local del playground. Este desafío no es un sitio de Wompi.
      </div>

      <div className="panel-card">
        <div className="panel-heading">
          <h1 className="panel-title" style={{ fontSize: "1.15rem" }}>
            Verificación del banco emisor
          </h1>
          <p className="panel-subtitle">
            Elige un resultado para continuar el flujo de verificación.
          </p>
        </div>

        <div className="inline-actions" style={{ marginTop: 0 }}>
          <button type="button" onClick={() => complete(true)} className="btn btn-wompi">
            Aprobar autenticación
          </button>
          <button
            type="button"
            onClick={() => complete(false)}
            className="btn btn-secondary"
            style={{ color: "var(--color-danger)" }}
          >
            Rechazar autenticación
          </button>
        </div>
      </div>
    </div>
  );
}
