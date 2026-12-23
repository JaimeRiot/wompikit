"use client";

import { WompiCardForm, WompiProvider, WompiThreeDsChallenge } from "@wompikit/react";
import type { TokenizeCardOutput } from "@wompikit/types";
import { useMemo, useState } from "react";
import { createMockWompiClient } from "../lib/mock-client";
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon, ShieldIcon } from "./icons";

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

  const authFailed = authStatus?.startsWith("No se completó") ?? false;

  return (
    <div className="workspace workspace-split">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Verificación 3D Secure</h2>
            <p className="panel-desc">
              Tokeniza una tarjeta de prueba y abre el desafío simulado del banco.
            </p>
          </div>
        </div>

        <div className="callout callout-warning">
          <InfoIcon size={16} />
          <p>
            Simulación local: el desafío 3D Secure lo sirve este playground. Con credenciales
            reales, la dirección es la que devuelve la API al crear la transacción.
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

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Progreso</h2>
            <p className="panel-desc">Etapas del flujo de verificación.</p>
          </div>
        </div>

        <ol className="steps">
          <li className={token ? "step step-done" : "step step-active"}>
            <span className="step-index" aria-hidden="true">
              1
            </span>
            <div className="step-body">
              <span className="step-title">Tarjeta tokenizada</span>
              <span className="step-desc">
                {token ? token.tarjetaEnmascarada : "Completa el formulario para comenzar."}
              </span>
            </div>
          </li>
          <li className={authStatus ? "step step-done" : show3Ds ? "step step-active" : "step"}>
            <span className="step-index" aria-hidden="true">
              2
            </span>
            <div className="step-body">
              <span className="step-title">Desafío 3DS</span>
              <span className="step-desc">
                {show3Ds
                  ? "Esperando la respuesta del banco simulado."
                  : authStatus
                    ? "Desafío completado."
                    : "Se abre al tokenizar la tarjeta."}
              </span>
            </div>
          </li>
          <li className={authStatus ? (authFailed ? "step step-error" : "step step-done") : "step"}>
            <span className="step-index" aria-hidden="true">
              3
            </span>
            <div className="step-body">
              <span className="step-title">Resultado</span>
              <span className="step-desc">{authStatus ?? "Pendiente."}</span>
            </div>
          </li>
        </ol>

        {token && (
          <dl className="kv">
            <dt>Token</dt>
            <dd className="mono">{token.token}</dd>
            <dt>Tarjeta</dt>
            <dd className="mono">{token.tarjetaEnmascarada}</dd>
          </dl>
        )}

        {error && (
          <div className="notice notice-error" role="alert">
            <AlertTriangleIcon size={16} />
            <p>{error}</p>
          </div>
        )}

        {authStatus && (
          <div className={`notice ${authFailed ? "notice-error" : "notice-success"}`} role="status">
            {authFailed ? <AlertTriangleIcon size={16} /> : <CheckCircleIcon size={16} />}
            <p>{authStatus}</p>
          </div>
        )}

        {!token && !error && !authStatus && (
          <div className="empty-state">
            <ShieldIcon size={20} />
            <span className="empty-title">Flujo sin iniciar</span>
            <span className="empty-desc">
              Completa el formulario para iniciar la verificación 3D Secure.
            </span>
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
