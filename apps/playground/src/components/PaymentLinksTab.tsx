"use client";

import type React from "react";
import { useState } from "react";
import {
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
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
      ? { label: "Datos de ejemplo", tone: "badge-warning" }
      : result.estaProductivo === false
        ? { label: "Modo desarrollo", tone: "badge-warning" }
        : { label: "Producción", tone: "badge-success" }
    : null;

  return (
    <div className="narrow">
      <div className="panel-card">
        <div className="panel-heading">
          <h2 className="panel-title">Enlaces de pago</h2>
          <p className="panel-subtitle">
            Genera un enlace de cobro para compartir por WhatsApp, correo o redes sociales.
          </p>
        </div>

        <form onSubmit={handleGenerate} className="form-stack">
          <div className="field">
            <label className="field-label" htmlFor="monto-input">
              Monto (USD) *
            </label>
            <input
              id="monto-input"
              type="number"
              step="0.01"
              min="0.01"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              required
              className="input"
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="nombre-input">
              Concepto *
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
            <label className="field-label" htmlFor="desc-input">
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
                <ZapIcon size={18} />
                <span>Generar enlace de pago</span>
              </>
            )}
          </button>
        </form>

        {error && (
          <div className="notice notice-error" role="alert" style={{ marginTop: "1rem" }}>
            <p>{error}</p>
          </div>
        )}

        {result && (
          <output className="result-box result-success">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "0.75rem",
              }}
            >
              <span className="result-title">
                <CheckCircleIcon size={18} />
                Enlace generado
              </span>
              {modeBadge && <span className={`badge ${modeBadge.tone}`}>{modeBadge.label}</span>}
            </div>

            <div className="link-row">
              <input
                type="text"
                readOnly
                value={result.urlEnlace}
                aria-label="Enlace de pago generado"
                className="input"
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

            <div className="inline-actions" style={{ marginTop: 0 }}>
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
              >
                <WhatsAppIcon size={18} />
                <span>Compartir por WhatsApp</span>
              </a>

              <a
                href={result.urlEnlace}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline"
              >
                <span>Abrir enlace de pago</span>
                <ExternalLinkIcon size={14} />
              </a>
            </div>
          </output>
        )}
      </div>
    </div>
  );
}
