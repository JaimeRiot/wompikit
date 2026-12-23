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

      <div className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">Verificación del banco emisor</h1>
            <p className="panel-desc">
              Elige un resultado para continuar el flujo de verificación.
            </p>
          </div>
        </div>

        <div className="inline-actions">
          <button type="button" onClick={() => complete(true)} className="btn btn-primary">
            Aprobar autenticación
          </button>
          <button
            type="button"
            onClick={() => complete(false)}
            className="btn btn-secondary btn-danger-ghost"
          >
            Rechazar autenticación
          </button>
        </div>
      </div>
    </div>
  );
}
