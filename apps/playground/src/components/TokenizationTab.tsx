"use client";

import { WompiCardForm, WompiProvider } from "@wompikit/react";
import type { TokenizeCardOutput } from "@wompikit/types";
import { useMemo, useState } from "react";
import { createMockWompiClient } from "../lib/mock-client";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  FlaskIcon,
  LockIcon,
} from "./icons";

export function TokenizationTab() {
  const client = useMemo(() => createMockWompiClient(), []);
  const [token, setToken] = useState<TokenizeCardOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const resetForm = () => {
    setToken(null);
    setError(null);
    setCopied(false);
    setFormKey((value) => value + 1);
  };

  const copyToken = async () => {
    const value = token?.token;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="workspace workspace-split">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Tokenizar tarjeta</h2>
            <p className="panel-desc">
              Convierte los datos de una tarjeta en un token simulado. No se envía nada a Wompi.
            </p>
          </div>
        </div>

        <WompiProvider client={client} locale="es">
          <WompiCardForm
            key={formKey}
            submitText="Tokenizar tarjeta"
            onSuccess={(result) => {
              setError(null);
              setCopied(false);
              setToken(result);
            }}
            onError={(err) => {
              setToken(null);
              setError(err.message);
            }}
          />
        </WompiProvider>

        <p className="helper">
          Prueba con <code>4111 1111 1111 1111</code>, una fecha futura y el código <code>123</code>
          .
        </p>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Resultado</h2>
            <p className="panel-desc">Token y tarjeta enmascarada de la simulación.</p>
          </div>
        </div>

        {!token && !error && (
          <div className="empty-state">
            <LockIcon size={20} />
            <span className="empty-title">Sin token todavía</span>
            <span className="empty-desc">
              Completa el formulario para ver el token y la tarjeta enmascarada.
            </span>
          </div>
        )}

        {token && (
          <output className="result-stack">
            <div className="result-head">
              <span className="result-title result-title-success">
                <CheckCircleIcon size={16} />
                Tarjeta tokenizada
              </span>
              <span className="wk-badge wk-badge-neutral">Simulado</span>
            </div>
            <dl className="kv">
              <dt>Token</dt>
              <dd className="mono">{token.token}</dd>
              <dt>Tarjeta</dt>
              <dd className="mono">{token.tarjetaEnmascarada}</dd>
            </dl>
            <div className="inline-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={copyToken}>
                {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                <span>{copied ? "Copiado" : "Copiar token"}</span>
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
                Tokenizar otra tarjeta
              </button>
            </div>
          </output>
        )}

        {error && (
          <div className="notice notice-error" role="alert">
            <AlertTriangleIcon size={16} />
            <p>{error}</p>
          </div>
        )}

        <div className="callout">
          <FlaskIcon size={16} />
          <p>
            Usa la tokenización cuando necesites guardar una tarjeta para cobros posteriores; cada
            cobro vuelve a solicitar el código de seguridad. Para cobros recurrentes automáticos se
            usa un enlace de pago recurrente con afiliación del comprador.
          </p>
        </div>
      </div>
    </div>
  );
}
