"use client";

import { WompiCardForm, WompiProvider } from "@wompikit/react";
import type { TokenizeCardOutput } from "@wompikit/types";
import { useMemo, useState } from "react";
import { createMockWompiClient } from "../lib/mock-client";
import { CheckCircleIcon, InfoIcon, LockIcon } from "./icons";

export function TokenizationTab() {
  const client = useMemo(() => createMockWompiClient(), []);
  const [token, setToken] = useState<TokenizeCardOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const resetForm = () => {
    setToken(null);
    setError(null);
    setFormKey((value) => value + 1);
  };

  return (
    <div className="two-col">
      <div className="panel-card">
        <div className="panel-heading">
          <h2 className="panel-title">Tokenización de tarjetas</h2>
          <p className="panel-subtitle">
            Convierte los datos de una tarjeta en un token que reemplaza el número completo. El
            formulario valida el número, la fecha de vencimiento y el código de seguridad.
          </p>
        </div>

        <WompiProvider client={client} locale="es">
          <WompiCardForm
            key={formKey}
            submitText="Tokenizar tarjeta"
            onSuccess={(result) => {
              setError(null);
              setToken(result);
            }}
            onError={(err) => {
              setToken(null);
              setError(err.message);
            }}
          />
        </WompiProvider>

        <p className="field-help" style={{ marginTop: "0.75rem" }}>
          Para probar, usa 4111 1111 1111 1111, una fecha futura y el código 123.
        </p>
      </div>

      <div className="panel-card">
        <div className="panel-heading">
          <h2 className="panel-title">Resultado</h2>
          <p className="panel-subtitle">
            La simulación se resuelve en tu navegador y no envía datos a Wompi.
          </p>
        </div>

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
            <div className="inline-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetForm}>
                Tokenizar otra tarjeta
              </button>
            </div>
          </output>
        )}

        {error && (
          <div className="notice notice-error" role="alert">
            <p>{error}</p>
          </div>
        )}

        {!token && !error && (
          <div className="notice notice-info">
            <InfoIcon size={18} />
            <p>Completa el formulario para ver el token y la tarjeta enmascarada.</p>
          </div>
        )}

        <div className="notice notice-warning" style={{ marginTop: "1rem" }}>
          <LockIcon size={18} />
          <div>
            <p>
              <strong>Cuándo usar tokenización:</strong> cuando el comercio necesita guardar una
              tarjeta para cobros posteriores. Cada cobro vuelve a solicitar el código de seguridad.
            </p>
            <p>
              Para cobros recurrentes automáticos se usa un enlace de pago recurrente con afiliación
              del comprador.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
