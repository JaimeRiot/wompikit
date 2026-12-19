"use client";

import { useState } from "react";
import { AlertTriangleIcon, CheckCircleIcon, SendIcon, XCircleIcon } from "./icons";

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
  const [testResult, setTestResult] = useState<{
    status: number;
    data: unknown;
  } | null>(null);

  const handleSelectEvent = (type: "aprobada" | "declinada") => {
    setSelectedEvent(type);
    setPayload(SAMPLE_PAYLOADS[type]);
    setTestResult(null);
  };

  const handleSendWebhook = async () => {
    setTesting(true);
    setTestResult(null);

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

  const isOk = testResult?.status === 200;

  return (
    <div className="narrow" style={{ maxWidth: "800px" }}>
      <div className="panel-card">
        <div className="panel-heading">
          <h2 className="panel-title">Notificaciones (webhooks)</h2>
          <p className="panel-subtitle">
            Envía un evento de ejemplo firmado con HMAC-SHA256 y comprueba la validación y la
            ventana de 300 segundos contra eventos repetidos.
          </p>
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

        <div className="field" style={{ marginBottom: "1rem" }}>
          <label className="field-label" htmlFor="payload-textarea">
            Contenido JSON del evento
          </label>
          <textarea
            id="payload-textarea"
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            rows={12}
            className="textarea code"
          />
          <span className="field-help">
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
              <SendIcon size={18} />
              <span>Firmar y enviar notificación</span>
            </>
          )}
        </button>

        {testResult && (
          <output className={`result-box ${isOk ? "result-success" : "result-error"}`}>
            <span className="result-title">
              {isOk ? <CheckCircleIcon size={18} /> : <AlertTriangleIcon size={18} />}
              <span>
                {isOk
                  ? "Notificación verificada (código 200)"
                  : `Firma no válida (código ${testResult.status})`}
              </span>
            </span>
            <pre className="code-block">{JSON.stringify(testResult.data, null, 2)}</pre>
          </output>
        )}
      </div>
    </div>
  );
}
