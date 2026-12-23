"use client";

import type React from "react";
import { useState } from "react";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  LinkIcon,
  WhatsAppIcon,
  ZapIcon,
} from "./icons";

interface LinkResult {
  urlEnlace: string;
  idEnlace: string;
  monto: number;
  nombre: string;
  isMock?: boolean;
  estaProductivo?: boolean;
}

export function PaymentLinksTab() {
  const [monto, setMonto] = useState("25.00");
  const [nombre, setNombre] = useState("Consultoría técnica WompiKit");
  const [descripcion, setDescripcion] = useState("Sesión de asesoría de 1 hora");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LinkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setCopied(false);
    setError(null);

    try {
      const res = await fetch("/api/payment-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monto: Number(monto),
          nombre,
          descripcion,
        }),
      });

      const data = await res.json();
      if (data.success && data.link) {
        setResult({
          urlEnlace: data.link.urlEnlace,
          idEnlace: data.link.idEnlace || data.link.id,
          monto: data.link.monto,
          nombre: data.link.nombre,
          isMock: data.isMock,
          estaProductivo: data.link.estaProductivo,
        });
      } else {
        setResult(null);
        setError(
          data.error || "No se pudo generar el enlace. Revisa los datos e intenta de nuevo."
        );
      }
    } catch {
      setResult(null);
      setError("No se pudo conectar con el servidor del playground. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.urlEnlace);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("No se pudo copiar el enlace. Selecciónalo y cópialo manualmente.");
    }
  };

  const whatsappShareUrl = result
    ? `https://wa.me/?text=${encodeURIComponent(
        `Hola, puede pagar "${result.nombre}" por $${result.monto.toFixed(
          2
        )} USD con este enlace de Wompi: ${result.urlEnlace}`
      )}`
    : "";

  const modeBadge = result
    ? result.isMock
      ? { label: "Datos de ejemplo", tone: "wk-badge wk-badge-warning" }
      : result.estaProductivo === false
        ? { label: "Modo desarrollo", tone: "wk-badge wk-badge-warning" }
        : { label: "Producción", tone: "wk-badge wk-badge-success" }
    : null;

  return (
    <div className="workspace workspace-split">
      <form className="panel" onSubmit={handleGenerate}>
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Crear enlace de pago</h2>
            <p className="panel-desc">
              Genera un enlace de cobro para compartir por WhatsApp, correo o redes sociales.
            </p>
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="monto-input">
            Monto (USD)
          </label>
          <input
            id="monto-input"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            required
            className="input"
            aria-describedby="monto-help"
          />
          <span id="monto-help" className="helper">
            Ejemplo: 25.00
          </span>
        </div>

        <div className="field">
          <label className="label" htmlFor="nombre-input">
            Concepto
          </label>
          <input
            id="nombre-input"
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            className="input"
          />
        </div>

        <div className="field">
          <label className="label" htmlFor="desc-input">
            Descripción
          </label>
          <textarea
            id="desc-input"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={3}
            className="textarea"
          />
        </div>

        <button type="submit" disabled={loading} className="btn btn-primary btn-block">
          {loading ? (
            <span>Generando enlace…</span>
          ) : (
            <>
              <ZapIcon size={16} />
              <span>Generar enlace de pago</span>
            </>
          )}
        </button>
      </form>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Resultado</h2>
            <p className="panel-desc">El enlace generado y su modo de origen.</p>
          </div>
        </div>

        {!result && !error && (
          <div className="empty-state">
            <LinkIcon size={20} />
            <span className="empty-title">Aún no hay enlace</span>
            <span className="empty-desc">
              Completa el formulario y genera un enlace para verlo aquí.
            </span>
          </div>
        )}

        {error && (
          <div className="notice notice-error" role="alert">
            <AlertTriangleIcon size={16} />
            <p>{error}</p>
          </div>
        )}

        {result && (
          <output className="result-stack">
            <div className="result-head">
              <span className="result-title result-title-success">
                <CheckCircleIcon size={16} />
                Enlace generado
              </span>
              {modeBadge && <span className={modeBadge.tone}>{modeBadge.label}</span>}
            </div>

            <div className="url-row">
              <input
                type="text"
                readOnly
                value={result.urlEnlace}
                aria-label="Enlace de pago generado"
                className="input mono"
              />
              <button type="button" onClick={copyToClipboard} className="btn btn-secondary">
                {copied ? (
                  <>
                    <CheckIcon size={14} />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <CopyIcon size={14} />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

            <dl className="kv">
              <dt>Concepto</dt>
              <dd>{result.nombre}</dd>
              <dt>Monto</dt>
              <dd className="tabular">${result.monto.toFixed(2)} USD</dd>
              <dt>ID</dt>
              <dd className="mono">{result.idEnlace}</dd>
            </dl>

            <div className="inline-actions">
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
              >
                <WhatsAppIcon size={16} />
                <span>Compartir por WhatsApp</span>
              </a>
              <a href={result.urlEnlace} target="_blank" rel="noreferrer" className="btn btn-ghost">
                <span>Abrir enlace</span>
                <ExternalLinkIcon size={14} />
              </a>
            </div>
          </output>
        )}
      </div>
    </div>
  );
}
