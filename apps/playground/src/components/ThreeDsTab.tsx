"use client";

import { WompiCardForm, WompiProvider, WompiThreeDsChallenge } from "@wompikit/react";
import type { TokenizeCardOutput } from "@wompikit/types";
import { useMemo, useState } from "react";
import { createMockWompiClient } from "../lib/mock-client";
import { CheckCircleIcon, InfoIcon } from "./icons";

export function ThreeDsTab() {
  const client = useMemo(() => createMockWompiClient(), []);
  const [token, setToken] = useState<TokenizeCardOutput | null>(null);
  const [show3Ds, setShow3Ds] = useState(false);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resetFlow = () => {
    setToken(null);
    setAuthStatus(null);
    setError(null);
    setShow3Ds(false);
  };

  return (
    <div className="two-col">
      <div className="panel-card">
        <div className="panel-heading">
          <h2 className="panel-title">Verificación 3D Secure</h2>
          <p className="panel-subtitle">
            Prueba el formulario de tarjeta y la ventana de verificación del banco. La tarjeta se
            tokeniza de forma simulada y el desafío se sirve desde este entorno.
          </p>
        </div>

        <div className="notice notice-warning" style={{ marginBottom: "1.25rem" }}>
          <InfoIcon size={18} />
          <p>
            Simulación local: el desafío 3D Secure lo sirve este playground, no un sitio de Wompi.
            Con credenciales reales, la dirección debe ser la que devuelve la API al crear la
            transacción.
          </p>
        </div>

        <WompiProvider client={client} locale="es">
          <WompiCardForm
            submitText="Tokenizar y continuar"
            onSuccess={(cardToken) => {
              setError(null);
              setAuthStatus(null);
              setToken(cardToken);
              setShow3Ds(true);
            }}
            onError={(err) => {
              setError(err.message);
            }}
          />

          <WompiThreeDsChallenge
            isOpen={show3Ds}
            challengeUrl="/mock/three-ds"
            onSuccess={() => {
              setShow3Ds(false);
              setAuthStatus("Autenticación completada. La transacción fue aprobada.");
            }}
            onFailure={() => {
              setShow3Ds(false);
              setAuthStatus("No se completó la autenticación 3D Secure.");
            }}
            onClose={() => setShow3Ds(false)}
          />
        </WompiProvider>
      </div>

      <div className="panel-card">
        <div className="panel-heading">
          <h2 className="panel-title">Resultado</h2>
          <p className="panel-subtitle">Estados que devuelve el flujo de verificación.</p>
        </div>

        {error && (
          <div className="notice notice-error" role="alert">
            <p>{error}</p>
          </div>
        )}

        {token && (
          <output className="result-box result-success">
            <span className="result-title">
              <CheckCircleIcon size={16} />
              Tarjeta tokenizada
            </span>
            <dl className="result-meta">
              <dt>Token</dt>
              <dd className="mono">{token.token}</dd>
              <dt>Tarjeta</dt>
              <dd>{token.tarjetaEnmascarada}</dd>
            </dl>
          </output>
        )}

        {authStatus && (
          <output className="notice notice-info" style={{ marginTop: "0.75rem" }}>
            <p>{authStatus}</p>
          </output>
        )}

        {!token && !error && !authStatus && (
          <div className="notice notice-info">
            <p>Completa el formulario para iniciar la verificación 3D Secure.</p>
          </div>
        )}

        {(token || authStatus) && (
          <div className="inline-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFlow}>
              Iniciar otra verificación
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
