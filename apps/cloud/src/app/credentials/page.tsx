"use client";

import type { WompiRegion } from "@wompikit/types";
import { useState } from "react";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  RefreshCwIcon,
} from "../../components/icons";
import { useCloud } from "../../context/CloudContext";

type CredentialRecord = {
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  environment: "live" | "test";
  lastRotated: string;
};

const REGION_NAMES: Record<WompiRegion, string> = {
  sv: "El Salvador",
  gt: "Guatemala",
  pa: "Panamá",
};

export default function CredentialsPage() {
  const { region, setRegion } = useCloud();
  const [showSecret, setShowSecret] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [connectionResult, setConnectionResult] = useState<{
    status: "idle" | "success" | "error";
    message?: string;
  }>({ status: "idle" });

  const [credentials, setCredentials] = useState<Record<WompiRegion, CredentialRecord>>({
    sv: {
      clientId: "wompi_app_sv_9941a8b2",
      clientSecret: "wk_sec_9948172648291039847162534",
      webhookSecret: "whsec_wompi_sv_hmac_secret_production_2026",
      environment: "live",
      lastRotated: "14 feb 2026",
    },
    gt: {
      clientId: "wompi_app_gt_3310f5e1",
      clientSecret: "wk_sec_gt_4810293847561029384756",
      webhookSecret: "whsec_wompi_gt_hmac_secret_sandbox_2026",
      environment: "test",
      lastRotated: "01 mar 2026",
    },
    pa: {
      clientId: "",
      clientSecret: "",
      webhookSecret: "",
      environment: "test",
      lastRotated: "Nunca",
    },
  });

  const activeCreds = credentials[region];

  const handleTestConnection = () => {
    setTestingConnection(true);
    setConnectionResult({ status: "idle" });
    setNotice(null);

    setTimeout(() => {
      setTestingConnection(false);
      if (region === "pa" && !activeCreds.clientId) {
        setConnectionResult({
          status: "error",
          message: "Faltan las credenciales de Panamá para completar la comprobación.",
        });
      } else {
        setConnectionResult({
          status: "success",
          message:
            "Comprobación de ejemplo completada. La demostración no llamó a la API de Wompi ni generó un token real.",
        });
      }
    }, 900);
  };

  const updateCreds = (partial: Partial<CredentialRecord>) => {
    setCredentials((prev) => ({
      ...prev,
      [region]: { ...prev[region], ...partial },
    }));
  };

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Credenciales</h1>
          <p className="page-subtitle">
            Claves de acceso a Wompi por país. Esta vista es una demostración: los valores son de
            ejemplo y no se guardan.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConnection}
            className="btn btn-wompi"
          >
            <RefreshCwIcon size={16} className={testingConnection ? "spin" : ""} />
            <span>{testingConnection ? "Comprobando…" : "Probar conexión"}</span>
          </button>
        </div>
      </div>

      {connectionResult.status === "success" && (
        <output className="notice notice-success">
          <CheckCircleIcon size={18} />
          <p>{connectionResult.message}</p>
        </output>
      )}

      {connectionResult.status === "error" && (
        <output className="notice notice-error">
          <AlertTriangleIcon size={18} />
          <p>{connectionResult.message}</p>
        </output>
      )}

      {notice && (
        <output className="notice notice-info">
          <p>{notice}</p>
        </output>
      )}

      <fieldset className="grid-3 field-reset" aria-label="Regiones">
        {(["sv", "gt", "pa"] as WompiRegion[]).map((r) => {
          const isSelected = region === r;
          const cred = credentials[r];
          const isConfigured = Boolean(cred.clientId);

          return (
            <button
              type="button"
              key={r}
              onClick={() => setRegion(r)}
              aria-pressed={isSelected}
              className="card region-card"
              style={{
                borderColor: isSelected ? "var(--color-primary)" : "var(--border-color)",
                backgroundColor: isSelected ? "var(--bg-card-hover)" : "var(--bg-card)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                }}
              >
                <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>{REGION_NAMES[r]}</span>
                <span className={`badge ${isConfigured ? "badge-success" : "badge-neutral"}`}>
                  {isConfigured ? "Configurado" : "Pendiente"}
                </span>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                Entorno:{" "}
                <strong style={{ color: "var(--text-primary)" }}>
                  {cred.environment === "live" ? "Producción" : "Prueba"}
                </strong>
              </div>
              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                Última actualización: {cred.lastRotated}
              </div>
            </button>
          );
        })}
      </fieldset>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Datos de integración — {REGION_NAMES[region]}</h2>
            <p className="card-subtitle">
              Estos valores se usarían para conectar el SDK con Wompi.
            </p>
          </div>
          <span className="badge badge-neutral">
            <LockIcon size={12} />
            <span>Cifrado en reposo</span>
          </span>
        </div>

        <div className="stack">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="wompi-client-id">
              Identificador de aplicación (Client ID)
            </label>
            <input
              id="wompi-client-id"
              type="text"
              className="form-input"
              value={activeCreds.clientId}
              placeholder="wompi_app_sv_12345678"
              onChange={(e) => updateCreds({ clientId: e.target.value })}
            />
            <span className="form-help">
              Identificador público de tu aplicación en el panel de Wompi.
            </span>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="wompi-client-secret">
              Clave secreta (Client Secret)
            </label>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                id="wompi-client-secret"
                type={showSecret ? "text" : "password"}
                className="form-input"
                value={activeCreds.clientSecret}
                placeholder="wk_sec_..."
                onChange={(e) => updateCreds({ clientSecret: e.target.value })}
              />
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowSecret((prev) => !prev)}
                aria-label={showSecret ? "Ocultar clave secreta" : "Mostrar clave secreta"}
                aria-pressed={showSecret}
              >
                {showSecret ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
              </button>
            </div>
            <span className="form-help">
              Clave privada para autenticar las solicitudes a Wompi. No la compartas.
            </span>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="wompi-webhook-secret">
              Secreto de notificaciones
            </label>
            <input
              id="wompi-webhook-secret"
              type="password"
              className="form-input"
              value={activeCreds.webhookSecret}
              placeholder="whsec_..."
              onChange={(e) => updateCreds({ webhookSecret: e.target.value })}
            />
            <span className="form-help">
              Se usa para verificar que las notificaciones provienen de Wompi.
            </span>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "flex-end",
              gap: "0.75rem",
              marginTop: "0.25rem",
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNotice("Demostración: los cambios no se guardaron.")}
            >
              Descartar cambios
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                setNotice(
                  "Demostración: no se guardó nada. El backend real cifra las credenciales antes de almacenarlas."
                )
              }
            >
              Guardar credenciales
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
