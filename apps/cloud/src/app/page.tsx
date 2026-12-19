"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRightIcon,
  CreditCardIcon,
  DollarSignIcon,
  FileCheckIcon,
  PlusIcon,
  ShieldKeyIcon,
  TrendingUpIcon,
} from "../components/icons";
import { useCloud } from "../context/CloudContext";

const CHART_DATA = [
  { day: "03 mar", amount: 4800, count: 48 },
  { day: "04 mar", amount: 6200, count: 62 },
  { day: "05 mar", amount: 7900, count: 79 },
  { day: "06 mar", amount: 5400, count: 54 },
  { day: "07 mar", amount: 8900, count: 89 },
  { day: "08 mar", amount: 11200, count: 112 },
  { day: "09 mar", amount: 9800, count: 98 },
  { day: "10 mar", amount: 12400, count: 124 },
  { day: "11 mar", amount: 8700, count: 87 },
  { day: "12 mar", amount: 10500, count: 105 },
  { day: "13 mar", amount: 13800, count: 138 },
  { day: "14 mar", amount: 15200, count: 152 },
  { day: "15 mar", amount: 14100, count: 141 },
  { day: "16 mar", amount: 16800, count: 168 },
];

const RECENT_TRANSACTIONS = [
  {
    id: "tx_sv_883910",
    customer: "Carlos Mendoza",
    email: "carlos@acme.sv",
    amountCents: 12500,
    method: "Tarjeta de débito (Visa)",
    status: "Aprobada",
    time: "Hace 12 min",
    verified: true,
  },
  {
    id: "tx_sv_883909",
    customer: "Distribuidora San José",
    email: "pagos@distribuidorasj.com",
    amountCents: 45000,
    method: "Enlace de pago",
    status: "Aprobada",
    time: "Hace 28 min",
    verified: true,
  },
  {
    id: "tx_sv_883908",
    customer: "Elena Vásquez",
    email: "elena@techcorp.sv",
    amountCents: 2900,
    method: "Suscripción",
    status: "Aprobada",
    time: "Hace 1 hora",
    verified: false,
  },
  {
    id: "tx_sv_883907",
    customer: "Roberto Morales",
    email: "rmorales@gmail.com",
    amountCents: 7500,
    method: "Tarjeta de crédito (Mastercard)",
    status: "Rechazada",
    time: "Hace 2 horas",
    verified: false,
  },
];

export default function OverviewPage() {
  const { region, formatMoney } = useCloud();
  const [selectedBar, setSelectedBar] = useState(CHART_DATA.length - 1);

  const volumeCents = region === "gt" ? 110000000 : 14285000;
  const recurringCents = region === "gt" ? 9580000 : 1245000;
  const maxAmount = Math.max(...CHART_DATA.map((d) => d.amount));
  const activeBar = CHART_DATA[selectedBar];

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Resumen</h1>
          <p className="page-subtitle">
            Actividad de cobros, indicadores principales y estado de liquidaciones.
          </p>
        </div>

        <div className="page-actions">
          <Link href="/links" className="btn btn-wompi">
            <PlusIcon size={16} />
            <span>Generar enlace</span>
          </Link>
          <Link href="/credentials" className="btn btn-secondary">
            <ShieldKeyIcon size={16} />
            <span>Credenciales</span>
          </Link>
        </div>
      </div>

      <section className="notice notice-info" aria-label="Configuración del comercio">
        <div className="stack-sm" style={{ flex: "1 1 220px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
            <strong>Configuración del comercio</strong>
            <span className="badge badge-success">3 de 4 pasos completados</span>
          </div>
          <p style={{ color: "inherit" }}>
            Falta configurar la confirmación automática de pagos para recibir avisos en tu servidor.
          </p>
          <progress
            className="config-progress"
            value={75}
            max={100}
            aria-label="Progreso de configuración"
          />
        </div>
        <Link href="/credentials" className="btn btn-secondary btn-sm" style={{ flexShrink: 0 }}>
          <span>Configurar avisos</span>
          <ArrowRightIcon size={14} />
        </Link>
      </section>

      <div className="grid-metrics">
        <div className="metric-card">
          <div className="metric-header">
            <span>Volumen procesado</span>
            <DollarSignIcon size={18} style={{ color: "var(--color-wompi)" }} />
          </div>
          <div className="metric-value">{formatMoney(volumeCents)}</div>
          <div className="metric-subtext">
            <span className="metric-badge-success">+18.4%</span>
            <span>frente a los últimos 30 días</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Tasa de aprobación</span>
            <CreditCardIcon size={18} style={{ color: "var(--color-primary)" }} />
          </div>
          <div className="metric-value">98.6%</div>
          <div className="metric-subtext">
            <span>1,420 aprobadas · 20 rechazadas</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Ingresos recurrentes mensuales</span>
            <TrendingUpIcon size={18} style={{ color: "var(--color-wompi)" }} />
          </div>
          <div className="metric-value">{formatMoney(recurringCents)}</div>
          <div className="metric-subtext">
            <span className="metric-badge-success">+12.1%</span>
            <span>retención neta 108%</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Conciliación bancaria</span>
            <FileCheckIcon size={18} style={{ color: "var(--color-success)" }} />
          </div>
          <div className="metric-value">100%</div>
          <div className="metric-subtext">
            <span className="metric-badge-success">$0.00 en diferencias</span>
            <span>liquidado al día</span>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Volumen diario</h2>
              <p className="card-subtitle">
                {activeBar.day}: {formatMoney(activeBar.amount * 100)} en {activeBar.count} cobros
              </p>
            </div>
            <span className="badge badge-neutral">Últimos 14 días</span>
          </div>

          <section className="bar-chart" aria-label="Volumen diario de los últimos 14 días">
            {CHART_DATA.map((item, idx) => {
              const heightPercent = Math.max(12, Math.round((item.amount / maxAmount) * 100));
              const isSelected = selectedBar === idx;

              return (
                <button
                  key={item.day}
                  type="button"
                  className="bar-chart-item"
                  aria-pressed={isSelected}
                  aria-label={`${item.day}: ${formatMoney(item.amount * 100)}, ${item.count} cobros`}
                  onClick={() => setSelectedBar(idx)}
                >
                  <span
                    className="bar-chart-bar"
                    style={{ height: `${heightPercent}%` }}
                    aria-hidden="true"
                  />
                  <span aria-hidden="true">{item.day.split(" ")[0]}</span>
                </button>
              );
            })}
          </section>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Operaciones frecuentes</h2>
          </div>

          <div className="stack">
            <Link href="/links" className="quick-link">
              <span className="quick-link-icon quick-link-icon-primary">
                <PlusIcon size={18} />
              </span>
              <span>
                <strong>Nuevo enlace de pago</strong>
                <span className="cell-sub">Genera un enlace con QR y WhatsApp</span>
              </span>
            </Link>

            <Link href="/reconciliation" className="quick-link">
              <span className="quick-link-icon quick-link-icon-success">
                <FileCheckIcon size={18} />
              </span>
              <span>
                <strong>Conciliación bancaria</strong>
                <span className="cell-sub">Compara liquidaciones con transacciones</span>
              </span>
            </Link>

            <Link href="/credentials" className="quick-link">
              <span className="quick-link-icon quick-link-icon-warning">
                <ShieldKeyIcon size={18} />
              </span>
              <span>
                <strong>Probar credenciales</strong>
                <span className="cell-sub">Verifica la conexión con Wompi</span>
              </span>
            </Link>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Transacciones recientes</h2>
            <p className="card-subtitle">Últimos cobros registrados en la región seleccionada.</p>
          </div>
          <Link href="/transactions" className="btn btn-outline btn-sm">
            <span>Ver todas (1,440)</span>
            <ArrowRightIcon size={14} />
          </Link>
        </div>

        <div className="table-wrapper">
          <table className="cloud-table responsive">
            <thead>
              <tr>
                <th>Referencia</th>
                <th>Cliente</th>
                <th>Método</th>
                <th>Monto</th>
                <th>3D Secure</th>
                <th>Estado</th>
                <th>Hora</th>
              </tr>
            </thead>
            <tbody>
              {RECENT_TRANSACTIONS.map((tx) => (
                <tr key={tx.id}>
                  <td data-label="Referencia">
                    <span className="mono" style={{ color: "var(--color-primary)" }}>
                      {tx.id}
                    </span>
                  </td>
                  <td data-label="Cliente">
                    <div style={{ fontWeight: 600 }}>{tx.customer}</div>
                    <div className="cell-sub">{tx.email}</div>
                  </td>
                  <td data-label="Método">{tx.method}</td>
                  <td data-label="Monto" style={{ fontWeight: 700 }}>
                    {formatMoney(tx.amountCents)}
                  </td>
                  <td data-label="3D Secure">
                    {tx.verified ? (
                      <span className="badge badge-success">Verificado</span>
                    ) : (
                      <span className="badge badge-neutral">No aplica</span>
                    )}
                  </td>
                  <td data-label="Estado">
                    <span
                      className={`badge ${tx.status === "Aprobada" ? "badge-success" : "badge-danger"}`}
                    >
                      {tx.status}
                    </span>
                  </td>
                  <td data-label="Hora" style={{ color: "var(--text-muted)" }}>
                    {tx.time}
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
