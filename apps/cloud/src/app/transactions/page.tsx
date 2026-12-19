"use client";

import { useState } from "react";
import {
  CheckCircleIcon,
  CopyIcon,
  CreditCardIcon,
  DownloadIcon,
  SearchIcon,
} from "../../components/icons";
import { useCloud } from "../../context/CloudContext";

interface TransactionDetail {
  id: string;
  wompiId: string;
  customerName: string;
  customerEmail: string;
  amountCents: number;
  currency: string;
  status: "Aprobada" | "Rechazada" | "Pendiente" | "Reembolsada";
  method: string;
  cardLast4: string;
  cardBrand: "visa" | "mastercard";
  date: string;
  region: "sv" | "gt" | "pa";
  wompiFeeCents: number;
  taxCents: number;
  netCents: number;
  threeDs: {
    authenticated: boolean;
    version: string;
    eci: string;
    cavv: string;
    liabilityShift: "MERCHANT_PROTECTED" | "NONE";
  };
  rawPayload: Record<string, unknown>;
}

const TRANSACTIONS: TransactionDetail[] = [
  {
    id: "ord_acme_9001",
    wompiId: "wtx_sv_883910_live",
    customerName: "Carlos Mendoza",
    customerEmail: "carlos@acme.sv",
    amountCents: 12500,
    currency: "USD",
    status: "Aprobada",
    method: "Tarjeta de débito",
    cardLast4: "4242",
    cardBrand: "visa",
    date: "16 mar 2026, 15:44",
    region: "sv",
    wompiFeeCents: 381,
    taxCents: 50,
    netCents: 12069,
    threeDs: {
      authenticated: true,
      version: "2.2.0",
      eci: "05",
      cavv: "AAABBIIFmXn/V1ZDV0E4AAAAAAA=",
      liabilityShift: "MERCHANT_PROTECTED",
    },
    rawPayload: {
      idTransaccion: "wtx_sv_883910_live",
      monto: 125.0,
      moneda: "USD",
      estado: "Exitosa",
      codigoResultado: "00",
      mensajeResultado: "Transacción aprobada satisfactoriamente",
      tarjeta: {
        mascara: "4242",
        marca: "VISA",
        tipo: "DEBITO",
      },
      seguridad3DS: {
        autenticado: true,
        eci: "05",
        cavv: "AAABBIIFmXn/V1ZDV0E4AAAAAAA=",
        versionProtocolo: "2.2.0",
      },
    },
  },
  {
    id: "ord_acme_9000",
    wompiId: "wtx_sv_883909_live",
    customerName: "Distribuidora San José",
    customerEmail: "pagos@distribuidorasj.com",
    amountCents: 45000,
    currency: "USD",
    status: "Aprobada",
    method: "Enlace de pago",
    cardLast4: "5555",
    cardBrand: "mastercard",
    date: "16 mar 2026, 15:28",
    region: "sv",
    wompiFeeCents: 1308,
    taxCents: 170,
    netCents: 43522,
    threeDs: {
      authenticated: true,
      version: "2.2.0",
      eci: "02",
      cavv: "BBDDCCFFmXn/V1ZDV0E4BBBBBBB=",
      liabilityShift: "MERCHANT_PROTECTED",
    },
    rawPayload: {
      idTransaccion: "wtx_sv_883909_live",
      monto: 450.0,
      moneda: "USD",
      estado: "Exitosa",
      codigoResultado: "00",
    },
  },
  {
    id: "ord_acme_8999",
    wompiId: "wtx_sv_883908_live",
    customerName: "Elena Vásquez",
    customerEmail: "elena@techcorp.sv",
    amountCents: 2900,
    currency: "USD",
    status: "Aprobada",
    method: "Suscripción",
    cardLast4: "1881",
    cardBrand: "visa",
    date: "16 mar 2026, 14:15",
    region: "sv",
    wompiFeeCents: 108,
    taxCents: 14,
    netCents: 2778,
    threeDs: {
      authenticated: false,
      version: "No aplica",
      eci: "No aplica",
      cavv: "No aplica",
      liabilityShift: "NONE",
    },
    rawPayload: {
      idTransaccion: "wtx_sv_883908_live",
      monto: 29.0,
      moneda: "USD",
      estado: "Exitosa",
      recurrente: true,
    },
  },
  {
    id: "ord_acme_8998",
    wompiId: "wtx_sv_883907_live",
    customerName: "Roberto Morales",
    customerEmail: "rmorales@gmail.com",
    amountCents: 7500,
    currency: "USD",
    status: "Rechazada",
    method: "Tarjeta de crédito",
    cardLast4: "9012",
    cardBrand: "mastercard",
    date: "16 mar 2026, 13:40",
    region: "sv",
    wompiFeeCents: 0,
    taxCents: 0,
    netCents: 0,
    threeDs: {
      authenticated: false,
      version: "2.2.0",
      eci: "07",
      cavv: "",
      liabilityShift: "NONE",
    },
    rawPayload: {
      idTransaccion: "wtx_sv_883907_live",
      monto: 75.0,
      estado: "Rechazada",
      codigoResultado: "51",
      mensajeResultado: "Fondos insuficientes",
    },
  },
];

export default function TransactionsPage() {
  const { formatMoney } = useCloud();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("TODOS");
  const [methodFilter, setMethodFilter] = useState("TODOS");
  const [selectedTx, setSelectedTx] = useState<TransactionDetail | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = TRANSACTIONS.filter((tx) => {
    const query = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !query ||
      tx.customerName.toLowerCase().includes(query) ||
      tx.customerEmail.toLowerCase().includes(query) ||
      tx.wompiId.toLowerCase().includes(query) ||
      tx.id.toLowerCase().includes(query) ||
      tx.cardLast4.includes(query);

    const matchesStatus = statusFilter === "TODOS" || tx.status === statusFilter;
    const matchesMethod = methodFilter === "TODOS" || tx.method.includes(methodFilter);

    return matchesSearch && matchesStatus && matchesMethod;
  });

  const handleCopyPayload = async (payload: Record<string, unknown>) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2000);
    } catch {
      setNotice("No se pudo copiar el contenido. Selecciónalo y cópialo manualmente.");
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Transacciones</h1>
          <p className="page-subtitle">
            Consulta cobros, comisiones y verificación 3D Secure de cada operación.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            onClick={() =>
              setNotice("Demostración: la exportación CSV no está disponible en este panel.")
            }
            className="btn btn-secondary"
          >
            <DownloadIcon size={16} />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {notice && (
        <output className="notice notice-info">
          <p>{notice}</p>
        </output>
      )}

      <div className="card" style={{ padding: "1rem 1.25rem" }}>
        <div className="filter-bar">
          <div className="filter-search">
            <SearchIcon
              size={16}
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
              }}
            />
            <input
              type="search"
              className="form-input"
              style={{ paddingLeft: "2.25rem" }}
              placeholder="Buscar por referencia, cliente, correo o tarjeta"
              aria-label="Buscar transacciones"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="filter-field">
            <label htmlFor="tx-status" className="filter-label">
              Estado
            </label>
            <select
              id="tx-status"
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="TODOS">Todos</option>
              <option value="Aprobada">Aprobada</option>
              <option value="Rechazada">Rechazada</option>
              <option value="Pendiente">Pendiente</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="tx-method" className="filter-label">
              Método
            </label>
            <select
              id="tx-method"
              className="form-select"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
            >
              <option value="TODOS">Todos</option>
              <option value="Tarjeta">Tarjeta de crédito o débito</option>
              <option value="Enlace">Enlace de pago</option>
              <option value="Suscripción">Suscripción</option>
            </select>
          </div>
        </div>
      </div>

      <div className="table-wrapper">
        <table className="cloud-table responsive">
          <thead>
            <tr>
              <th>Referencia</th>
              <th>Cliente</th>
              <th>Método</th>
              <th>Monto bruto</th>
              <th>Comisión e IVA</th>
              <th>Monto neto</th>
              <th>3D Secure</th>
              <th>Estado</th>
              <th style={{ textAlign: "right" }}>Detalles</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                  No hay transacciones que coincidan con los filtros.
                </td>
              </tr>
            )}
            {filtered.map((tx) => (
              <tr key={tx.id}>
                <td data-label="Referencia">
                  <div className="mono" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                    {tx.wompiId}
                  </div>
                  <div className="cell-sub">
                    {tx.id} · {tx.date}
                  </div>
                </td>
                <td data-label="Cliente">
                  <div style={{ fontWeight: 600 }}>{tx.customerName}</div>
                  <div className="cell-sub">{tx.customerEmail}</div>
                </td>
                <td data-label="Método">
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <CreditCardIcon size={14} style={{ color: "var(--text-secondary)" }} />
                    <span>
                      {tx.method} •••• {tx.cardLast4}
                    </span>
                  </div>
                </td>
                <td data-label="Monto bruto" style={{ fontWeight: 700 }}>
                  {formatMoney(tx.amountCents)}
                </td>
                <td data-label="Comisión e IVA" style={{ color: "var(--color-danger)" }}>
                  -{formatMoney(tx.wompiFeeCents + tx.taxCents)}
                </td>
                <td
                  data-label="Monto neto"
                  style={{ color: "var(--color-wompi)", fontWeight: 700 }}
                >
                  {formatMoney(tx.netCents)}
                </td>
                <td data-label="3D Secure">
                  {tx.threeDs.authenticated ? (
                    <span className="badge badge-success">
                      <CheckCircleIcon size={12} />
                      <span>Protegido</span>
                    </span>
                  ) : (
                    <span className="badge badge-neutral">No aplica</span>
                  )}
                </td>
                <td data-label="Estado">
                  <span
                    className={`badge ${
                      tx.status === "Aprobada"
                        ? "badge-success"
                        : tx.status === "Rechazada"
                          ? "badge-danger"
                          : "badge-warning"
                    }`}
                  >
                    {tx.status}
                  </span>
                </td>
                <td data-label="Detalles" style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setCopiedPayload(false);
                      setSelectedTx(tx);
                    }}
                    aria-label={`Ver detalle de ${tx.wompiId}`}
                  >
                    Ver detalle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedTx && (
        <dialog
          open
          className="modal-backdrop"
          aria-label={`Detalle de ${selectedTx.wompiId}`}
          onClick={(e) => {
            // Only close when the backdrop itself is clicked, not the card inside it.
            if (e.target === e.currentTarget) setSelectedTx(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setSelectedTx(null);
          }}
        >
          <div className="modal-card" style={{ maxWidth: "680px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "1rem",
                marginBottom: "1.25rem",
                borderBottom: "1px solid var(--border-color)",
                paddingBottom: "1rem",
              }}
            >
              <div>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700 }}>Detalle de la transacción</h3>
                <span className="mono" style={{ color: "var(--text-muted)" }}>
                  {selectedTx.wompiId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="icon-button"
                aria-label="Cerrar detalle"
              >
                ✕
              </button>
            </div>

            <div className="stack">
              <div className="card card-subtle">
                <h4 className="card-title" style={{ fontSize: "0.92rem", marginBottom: "0.75rem" }}>
                  Liquidación
                </h4>
                <div className="stack-sm" style={{ fontSize: "0.86rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Monto cobrado al cliente</span>
                    <strong>{formatMoney(selectedTx.amountCents)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>
                      Comisión de procesamiento (2.85% + $0.25)
                    </span>
                    <span style={{ color: "var(--color-danger)" }}>
                      -{formatMoney(selectedTx.wompiFeeCents)}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>
                      Retención de IVA sobre la comisión (13%)
                    </span>
                    <span style={{ color: "var(--color-danger)" }}>
                      -{formatMoney(selectedTx.taxCents)}
                    </span>
                  </div>
                  <div
                    style={{
                      borderTop: "1px solid var(--border-color)",
                      paddingTop: "0.6rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      gap: "1rem",
                    }}
                  >
                    <strong>Monto neto depositado</strong>
                    <strong style={{ color: "var(--color-wompi)", fontSize: "1.05rem" }}>
                      {formatMoney(selectedTx.netCents)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="card card-subtle">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                    marginBottom: "0.75rem",
                  }}
                >
                  <h4 className="card-title" style={{ fontSize: "0.92rem" }}>
                    Verificación 3D Secure
                  </h4>
                  <span
                    className={`badge ${selectedTx.threeDs.authenticated ? "badge-success" : "badge-neutral"}`}
                  >
                    {selectedTx.threeDs.liabilityShift === "MERCHANT_PROTECTED"
                      ? "Comercio protegido"
                      : "Sin cobertura 3D Secure"}
                  </span>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                    gap: "0.75rem",
                    fontSize: "0.82rem",
                  }}
                >
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Versión del protocolo</span>
                    <div>{selectedTx.threeDs.version}</div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Código ECI</span>
                    <div>{selectedTx.threeDs.eci}</div>
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <span style={{ color: "var(--text-muted)" }}>
                      Valor de autenticación (CAVV)
                    </span>
                    <div
                      className="mono"
                      style={{ color: "var(--color-primary)", wordBreak: "break-all" }}
                    >
                      {selectedTx.threeDs.cavv || "No generado"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="card card-subtle">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.75rem",
                    marginBottom: "0.5rem",
                  }}
                >
                  <h4 className="card-title" style={{ fontSize: "0.92rem" }}>
                    Respuesta de Wompi (JSON)
                  </h4>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleCopyPayload(selectedTx.rawPayload)}
                  >
                    <CopyIcon size={12} />
                    <span>{copiedPayload ? "Copiado" : "Copiar JSON"}</span>
                  </button>
                </div>
                <pre
                  style={{
                    margin: 0,
                    backgroundColor: "#0c1f33",
                    padding: "0.85rem",
                    borderRadius: "8px",
                    fontSize: "0.74rem",
                    color: "#d7e6f2",
                    maxHeight: "180px",
                    overflow: "auto",
                  }}
                >
                  {JSON.stringify(selectedTx.rawPayload, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
