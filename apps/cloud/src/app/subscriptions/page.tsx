"use client";

import { useState } from "react";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CopyIcon,
  ExternalLinkIcon,
  PlusIcon,
  TrendingUpIcon,
} from "../../components/icons";
import { useCloud } from "../../context/CloudContext";

interface SubscriptionPlan {
  id: string;
  name: string;
  interval: "monthly" | "yearly";
  priceCents: number;
  activeSubscribers: number;
  mrrCents: number;
}

interface SubscriberItem {
  id: string;
  customerName: string;
  customerEmail: string;
  planName: string;
  status: "active" | "past_due" | "canceled";
  currentPeriodEnd: string;
  retryAttempts: number;
}

const PLANS: SubscriptionPlan[] = [
  {
    id: "plan_saas_starter",
    name: "Starter Cloud",
    interval: "monthly",
    priceCents: 2900,
    activeSubscribers: 42,
    mrrCents: 121800,
  },
  {
    id: "plan_saas_pro",
    name: "Pro Business",
    interval: "monthly",
    priceCents: 9900,
    activeSubscribers: 88,
    mrrCents: 871200,
  },
  {
    id: "plan_saas_enterprise",
    name: "Enterprise",
    interval: "monthly",
    priceCents: 29900,
    activeSubscribers: 10,
    mrrCents: 299000,
  },
];

const SUBSCRIBERS: SubscriberItem[] = [
  {
    id: "sub_10928",
    customerName: "Manuel Alfaro",
    customerEmail: "manuel@inversionesalfa.sv",
    planName: "Pro Business",
    status: "active",
    currentPeriodEnd: "12 abr 2026",
    retryAttempts: 0,
  },
  {
    id: "sub_10927",
    customerName: "Logística del Norte S.A.",
    customerEmail: "facturacion@logisticanorte.com",
    planName: "Enterprise",
    status: "active",
    currentPeriodEnd: "01 abr 2026",
    retryAttempts: 0,
  },
  {
    id: "sub_10926",
    customerName: "Valeria Gómez",
    customerEmail: "vgomez@boutiquev.com",
    planName: "Starter Cloud",
    status: "past_due",
    currentPeriodEnd: "15 mar 2026",
    retryAttempts: 2,
  },
  {
    id: "sub_10925",
    customerName: "Agencia Creativa Zenith",
    customerEmail: "admin@zenithcreativa.com",
    planName: "Pro Business",
    status: "active",
    currentPeriodEnd: "28 mar 2026",
    retryAttempts: 0,
  },
];

export default function SubscriptionsPage() {
  const { formatMoney } = useCloud();
  const [portalUrl, setPortalUrl] = useState<string | null>(null);
  const [generatingPortal, setGeneratingPortal] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGeneratePortal = (customerId: string) => {
    setGeneratingPortal(true);
    setTimeout(() => {
      setGeneratingPortal(false);
      const url = `https://cloud.wompikit.dev/portal/session_${Math.random().toString(36).substring(2, 12)}?customer=${customerId}`;
      setPortalUrl(url);
    }, 600);
  };

  const handleCopyPortal = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Enlace del portal copiado.");
    } catch {
      setNotice("No se pudo copiar el enlace. Selecciónalo y cópialo manualmente.");
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Suscripciones</h1>
          <p className="page-subtitle">
            Cobros recurrentes, reintentos automáticos y portal de clientes.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            onClick={() =>
              setNotice("Demostración: la creación de planes no está disponible en este panel.")
            }
            className="btn btn-wompi"
          >
            <PlusIcon size={16} />
            <span>Crear plan</span>
          </button>
        </div>
      </div>

      {notice && (
        <output className="notice notice-info">
          <p>{notice}</p>
        </output>
      )}

      <div className="grid-metrics">
        <div className="metric-card">
          <div className="metric-header">
            <span>Ingresos recurrentes mensuales</span>
            <TrendingUpIcon size={18} style={{ color: "var(--color-wompi)" }} />
          </div>
          <div className="metric-value">{formatMoney(1292000)}</div>
          <div className="metric-subtext">
            <span className="metric-badge-success">+14.2%</span>
            <span>140 suscriptores activos</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Ingresos recuperados</span>
            <CheckCircleIcon size={18} style={{ color: "var(--color-success)" }} />
          </div>
          <div className="metric-value">{formatMoney(241000)}</div>
          <div className="metric-subtext">
            <span>22 cobros recuperados con reintentos</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Cancelaciones involuntarias</span>
            <AlertTriangleIcon size={18} style={{ color: "var(--color-warning)" }} />
          </div>
          <div className="metric-value">0.8%</div>
          <div className="metric-subtext">
            <span>Reducidas con reintentos automáticos</span>
          </div>
        </div>
      </div>

      {portalUrl && (
        <output className="notice notice-info">
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ display: "block", marginBottom: "0.2rem" }}>
              Enlace del portal de cliente
            </strong>
            <span className="mono" style={{ wordBreak: "break-all" }}>
              {portalUrl}
            </span>
            <p style={{ marginTop: "0.35rem", fontSize: "0.8rem" }}>
              Enlace de ejemplo: no abre un portal real.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleCopyPortal(portalUrl)}
            >
              <CopyIcon size={14} />
              <span>Copiar enlace</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.open(portalUrl, "_blank", "noopener,noreferrer")}
            >
              <ExternalLinkIcon size={14} />
              <span>Abrir portal</span>
            </button>
          </div>
        </output>
      )}

      <section>
        <div className="card-header">
          <div>
            <h2 className="card-title">Planes recurrentes</h2>
            <p className="card-subtitle">Planes activos en el sistema de facturación.</p>
          </div>
        </div>

        <div className="grid-3">
          {PLANS.map((p) => (
            <div key={p.id} className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: "0.5rem",
                  marginBottom: "0.75rem",
                }}
              >
                <span style={{ fontWeight: 700, fontSize: "1.05rem" }}>{p.name}</span>
                <span className="badge badge-success">Activo</span>
              </div>

              <div
                style={{
                  fontSize: "1.65rem",
                  fontWeight: 750,
                  color: "var(--text-primary)",
                  letterSpacing: "-0.02em",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formatMoney(p.priceCents)}
                <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 500 }}>
                  {" "}
                  / mes
                </span>
              </div>

              <div
                style={{
                  borderTop: "1px solid var(--border-color)",
                  marginTop: "0.9rem",
                  paddingTop: "0.75rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.4rem",
                  fontSize: "0.84rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <span style={{ color: "var(--text-secondary)" }}>Suscriptores</span>
                  <strong>{p.activeSubscribers}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <span style={{ color: "var(--text-secondary)" }}>Ingresos mensuales</span>
                  <strong style={{ color: "var(--color-primary)" }}>
                    {formatMoney(p.mrrCents)}
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Suscriptores</h2>
            <p className="card-subtitle">
              Renovaciones, fallos de cobro y acceso al portal de clientes.
            </p>
          </div>
        </div>

        <div className="table-wrapper">
          <table className="cloud-table responsive">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Plan</th>
                <th>Próxima renovación</th>
                <th>Reintentos</th>
                <th>Estado</th>
                <th style={{ textAlign: "right" }}>Portal</th>
              </tr>
            </thead>
            <tbody>
              {SUBSCRIBERS.map((sub) => (
                <tr key={sub.id}>
                  <td data-label="Cliente">
                    <div style={{ fontWeight: 600 }}>{sub.customerName}</div>
                    <div className="cell-sub">{sub.customerEmail}</div>
                  </td>
                  <td data-label="Plan" style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                    {sub.planName}
                  </td>
                  <td data-label="Próxima renovación">{sub.currentPeriodEnd}</td>
                  <td data-label="Reintentos">
                    {sub.retryAttempts > 0 ? (
                      <span className="badge badge-warning">{sub.retryAttempts} intentos</span>
                    ) : (
                      <span className="badge badge-neutral">Sin incidencias</span>
                    )}
                  </td>
                  <td data-label="Estado">
                    <span
                      className={`badge ${
                        sub.status === "active"
                          ? "badge-success"
                          : sub.status === "past_due"
                            ? "badge-danger"
                            : "badge-neutral"
                      }`}
                    >
                      {sub.status === "active"
                        ? "Al día"
                        : sub.status === "past_due"
                          ? "Pago pendiente"
                          : "Cancelado"}
                    </span>
                  </td>
                  <td data-label="Portal" style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleGeneratePortal(sub.id)}
                      disabled={generatingPortal}
                    >
                      Generar enlace
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
