"use client";

import { useState } from "react";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DollarSignIcon,
  DownloadIcon,
  RefreshCwIcon,
} from "../../components/icons";
import { useCloud } from "../../context/CloudContext";

interface ReconciliationRecord {
  id: string;
  batchId: string;
  transactionId: string;
  wompiRef: string;
  expectedNetCents: number;
  bankSettledCents: number;
  feeCents: number;
  discrepancyCents: number;
  status: "CONCILIADO" | "DISCREPANCIA" | "EN_TRANSITO";
  date: string;
}

const RECORDS: ReconciliationRecord[] = [
  {
    id: "rec_901",
    batchId: "LIQ-2026-03-15-SV",
    transactionId: "tx_sv_883910",
    wompiRef: "wtx_sv_883910_live",
    expectedNetCents: 12069,
    bankSettledCents: 12069,
    feeCents: 431,
    discrepancyCents: 0,
    status: "CONCILIADO",
    date: "15 mar 2026",
  },
  {
    id: "rec_902",
    batchId: "LIQ-2026-03-15-SV",
    transactionId: "tx_sv_883909",
    wompiRef: "wtx_sv_883909_live",
    expectedNetCents: 43522,
    bankSettledCents: 43522,
    feeCents: 1478,
    discrepancyCents: 0,
    status: "CONCILIADO",
    date: "15 mar 2026",
  },
  {
    id: "rec_903",
    batchId: "LIQ-2026-03-14-SV",
    transactionId: "tx_sv_883850",
    wompiRef: "wtx_sv_883850_live",
    expectedNetCents: 19500,
    bankSettledCents: 19485,
    feeCents: 515,
    discrepancyCents: 15,
    status: "DISCREPANCIA",
    date: "14 mar 2026",
  },
  {
    id: "rec_904",
    batchId: "LIQ-2026-03-16-SV",
    transactionId: "tx_sv_883920",
    wompiRef: "wtx_sv_883920_live",
    expectedNetCents: 85000,
    bankSettledCents: 0,
    feeCents: 2600,
    discrepancyCents: 0,
    status: "EN_TRANSITO",
    date: "16 mar 2026",
  },
];

export default function ReconciliationPage() {
  const { formatMoney } = useCloud();
  const [simulating, setSimulating] = useState(false);
  const [filterStatus, setFilterStatus] = useState("TODOS");
  const [notice, setNotice] = useState<string | null>(null);

  const handleSimulateSettlement = () => {
    setSimulating(true);
    setTimeout(() => {
      setSimulating(false);
      setNotice("Demostración: la liquidación de ejemplo se marcó como importada.");
    }, 800);
  };

  const filtered = RECORDS.filter((r) => filterStatus === "TODOS" || r.status === filterStatus);

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Conciliación</h1>
          <p className="page-subtitle">
            Compara los depósitos bancarios con las transacciones registradas.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            onClick={handleSimulateSettlement}
            disabled={simulating}
            className="btn btn-secondary"
          >
            <RefreshCwIcon size={16} className={simulating ? "spin" : ""} />
            <span>{simulating ? "Conciliando…" : "Importar liquidación"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setNotice(
                "Demostración: la exportación del informe no está disponible en este panel."
              )
            }
            className="btn btn-primary"
          >
            <DownloadIcon size={16} />
            <span>Exportar informe</span>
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
            <span>Tasa de conciliación</span>
            <CheckCircleIcon size={18} style={{ color: "var(--color-success)" }} />
          </div>
          <div className="metric-value">99.8%</div>
          <div className="metric-subtext">
            <span className="metric-badge-success">Cierre sin diferencias</span>
            <span>cálculo automático</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Total liquidado</span>
            <DollarSignIcon size={18} style={{ color: "var(--color-wompi)" }} />
          </div>
          <div className="metric-value">{formatMoney(13850000)}</div>
          <div className="metric-subtext">
            <span>Transferencias confirmadas</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Diferencias detectadas</span>
            <AlertTriangleIcon size={18} style={{ color: "var(--color-warning)" }} />
          </div>
          <div className="metric-value">{formatMoney(15)}</div>
          <div className="metric-subtext">
            <span style={{ color: "var(--color-warning)" }}>1 transacción con diferencia</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: "1rem 1.25rem" }}>
        <div className="filter-bar">
          <div className="filter-field">
            <label htmlFor="reconciliation-status" className="filter-label">
              Estado
            </label>
            <select
              id="reconciliation-status"
              className="form-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="TODOS">Todos los registros</option>
              <option value="CONCILIADO">Conciliado</option>
              <option value="DISCREPANCIA">Con diferencia</option>
              <option value="EN_TRANSITO">En tránsito</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Transacciones y depósitos</h2>
            <p className="card-subtitle">
              Monto neto calculado frente al crédito real, con precisión de centavos.
            </p>
          </div>
        </div>

        <div className="table-wrapper">
          <table className="cloud-table responsive">
            <thead>
              <tr>
                <th>Lote / referencia</th>
                <th>Fecha</th>
                <th>Neto esperado</th>
                <th>Comisión</th>
                <th>Depósito real</th>
                <th>Diferencia</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                    No hay registros con este estado.
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td data-label="Lote / referencia">
                    <div style={{ fontWeight: 600 }}>{r.batchId}</div>
                    <div className="mono" style={{ color: "var(--color-primary)" }}>
                      {r.wompiRef}
                    </div>
                  </td>
                  <td data-label="Fecha" style={{ color: "var(--text-secondary)" }}>
                    {r.date}
                  </td>
                  <td data-label="Neto esperado" style={{ fontWeight: 600 }}>
                    {formatMoney(r.expectedNetCents)}
                  </td>
                  <td data-label="Comisión" style={{ color: "var(--color-danger)" }}>
                    -{formatMoney(r.feeCents)}
                  </td>
                  <td data-label="Depósito real" style={{ fontWeight: 700 }}>
                    {r.bankSettledCents > 0 ? formatMoney(r.bankSettledCents) : "—"}
                  </td>
                  <td data-label="Diferencia">
                    {r.discrepancyCents > 0 ? (
                      <span style={{ color: "var(--color-danger)", fontWeight: 700 }}>
                        -{formatMoney(r.discrepancyCents)}
                      </span>
                    ) : (
                      <span style={{ color: "var(--color-success)" }}>$0.00</span>
                    )}
                  </td>
                  <td data-label="Estado">
                    <span
                      className={`badge ${
                        r.status === "CONCILIADO"
                          ? "badge-success"
                          : r.status === "DISCREPANCIA"
                            ? "badge-danger"
                            : "badge-warning"
                      }`}
                    >
                      {r.status === "CONCILIADO"
                        ? "Conciliado"
                        : r.status === "DISCREPANCIA"
                          ? "Con diferencia"
                          : "En tránsito"}
                    </span>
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
