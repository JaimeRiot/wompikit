"use client";

import { useState } from "react";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  SendIcon,
  XCircleIcon,
} from "./icons";

const SAMPLE_PAYLOADS = {
  aprobada: JSON.stringify(
    {
      IdCuenta: "cuenta_demo_sv",
      FechaTransaccion: new Date().toISOString(),
      Monto: 35.0,
      ModuloUtilizado: "PagoNormal",
      FormaPagoUtilizada: "PagoNormal",
      IdTransaccion: "tx_sv_88992211",
      ResultadoTransaccion: "ExitosaAprobada",
      CodigoAutorizacion: "AUTH-874219",
      IdIntentoPago: "intento_88992211",
      Cantidad: 1,
      EsProductiva: false,
      cliente: {
        Nombre: "Mariana Rivera",
        Email: "mariana.rivera@example.sv",
        Telefono: "+503 7123-4567",
      },
    },
    null,
    2
  ),
  declinada: JSON.stringify(
    {
      IdCuenta: "cuenta_demo_sv",
      FechaTransaccion: new Date().toISOString(),
      Monto: 120.0,
      ModuloUtilizado: "PagoNormal",
      FormaPagoUtilizada: "PagoNormal",
      IdTransaccion: "tx_sv_55443322",
      ResultadoTransaccion: "ExitosaDeclinada",
      CodigoAutorizacion: null,
      IdIntentoPago: "intento_55443322",
      Cantidad: 1,
      EsProductiva: false,
      cliente: {
        Nombre: "Carlos Gómez",
        Email: "carlos.gomez@example.sv",
      },
    },
    null,
    2
  ),
};

export function WebhooksTab() {
  const [selectedEvent, setSelectedEvent] = useState<"aprobada" | "declinada">("aprobada");
  const [payload, setPayload] = useState(SAMPLE_PAYLOADS.aprobada);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: number;
    data: unknown;
  } | null>(null);

  const handleSelectEvent = (type: "aprobada" | "declinada") => {
    setSelectedEvent(type);
    setPayload(SAMPLE_PAYLOADS[type]);
    setTestResult(null);
    setCopied(false);
  };

  const handleSendWebhook = async () => {
    setTesting(true);
    setTestResult(null);
    setCopied(false);

    try {
      const secret = "demo_secret_key_123";
      const encoder = new TextEncoder();
      const cryptoKey = await crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      const signatureBuffer = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(payload));
      const hashHex = Array.from(new Uint8Array(signatureBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-playground-demo": "1",
          wompi_hash: hashHex,
        },
        body: payload,
      });

      const data = await res.json();
      setTestResult({ status: res.status, data });
    } catch (err: unknown) {
      setTestResult({
        status: 500,
        data: {
          error: err instanceof Error ? err.message : "No se pudo enviar la notificación.",
        },
      });
    } finally {
      setTesting(false);
    }
  };

  const copyResponse = async () => {
    if (!testResult) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(testResult.data, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const isOk = testResult?.status === 200;

  return (
    <div className="workspace workspace-split">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Evento</h2>
            <p className="panel-desc">
              Elige un evento de ejemplo, ajusta el JSON y envíalo firmado con HMAC-SHA256.
            </p>
          </div>
        </div>

        <fieldset className="segmented field-reset" aria-label="Tipo de evento">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={selectedEvent === "aprobada"}
            onClick={() => handleSelectEvent("aprobada")}
          >
            <CheckCircleIcon size={14} />
            <span>Pago aprobado</span>
          </button>
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={selectedEvent === "declinada"}
            onClick={() => handleSelectEvent("declinada")}
          >
            <XCircleIcon size={14} />
            <span>Pago declinado</span>
          </button>
        </fieldset>

        <div className="field">
          <label className="label" htmlFor="payload-textarea">
            Payload JSON
          </label>
          <textarea
            id="payload-textarea"
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            rows={14}
            className="textarea code"
          />
          <span className="helper">
            La firma se calcula en el navegador con la clave de demostración.
          </span>
        </div>

        <button
          type="button"
          onClick={handleSendWebhook}
          disabled={testing}
          className="btn btn-primary btn-block"
        >
          {testing ? (
            <span>Validando firma…</span>
          ) : (
            <>
              <SendIcon size={16} />
              <span>Firmar y enviar</span>
            </>
          )}
        </button>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Respuesta del receptor</h2>
            <p className="panel-desc">
              Resultado de la validación y de la ventana de 300 segundos.
            </p>
          </div>
        </div>

        {!testResult && (
          <div className="empty-state">
            <SendIcon size={20} />
            <span className="empty-title">Sin envíos todavía</span>
            <span className="empty-desc">
              Firma y envía una notificación para ver la respuesta aquí.
            </span>
          </div>
        )}

        {testResult && (
          <output className="result-stack">
            <div className="result-head">
              <span
                className={
                  isOk ? "result-title result-title-success" : "result-title result-title-error"
                }
              >
                {isOk ? <CheckCircleIcon size={16} /> : <AlertTriangleIcon size={16} />}
                {isOk ? "Notificación verificada" : `Firma no válida (código ${testResult.status})`}
              </span>
              <span className={`wk-badge ${isOk ? "wk-badge-success" : "wk-badge-danger"}`}>
                HTTP {testResult.status}
              </span>
            </div>

            <div className="code-block">
              <div className="code-head">
                <span>Respuesta JSON</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={copyResponse}>
                  {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                  <span>{copied ? "Copiado" : "Copiar"}</span>
                </button>
              </div>
              <pre>{JSON.stringify(testResult.data, null, 2)}</pre>
            </div>
          </output>
        )}
      </div>
    </div>
  );
}
