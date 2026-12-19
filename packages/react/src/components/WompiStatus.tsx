import type { TransactionDetail, TransactionResult } from "@wompikit/types";
import React from "react";
import { useWompiContext } from "../context/WompiContext.js";
import { normalizeResultadoTransaccion } from "../utils/transaction-status.js";

import { CheckIcon, ClockIcon, XIcon } from "./icons.js";

export interface WompiStatusProps {
  status?: TransactionResult | undefined;
  transaction?: TransactionDetail | null | undefined;
  authCode?: string | undefined;
  cardLast4?: string | undefined;
  message?: string | undefined;
  className?: string | undefined;
}

export function WompiStatus({
  status: propStatus,
  transaction,
  authCode: propAuthCode,
  cardLast4: propCardLast4,
  message: propMessage,
  className,
}: WompiStatusProps) {
  const { locale } = useWompiContext();
  const status =
    propStatus ??
    (transaction ? normalizeResultadoTransaccion(transaction.resultadoTransaccion) : undefined);

  if (!status) return null;

  const isApproved = status === "ExitosaAprobada";
  const isDeclined = status === "ExitosaDeclinada" || status === "Fallida";

  const badgeClass = isApproved
    ? "wompi-badge-success"
    : isDeclined
      ? "wompi-badge-error"
      : "wompi-badge-pending";

  const label =
    locale === "es"
      ? isApproved
        ? "Pago aprobado"
        : isDeclined
          ? "Pago no procesado"
          : "Procesando…"
      : isApproved
        ? "Payment approved"
        : isDeclined
          ? "Payment not processed"
          : "Processing…";

  const effectiveAuthCode = propAuthCode ?? transaction?.codigoAutorizacion;
  const effectiveCardLast4 = propCardLast4;
  const effectiveMessage = propMessage;

  return (
    <output
      className={`wompi-status-card ${className ?? ""}`}
      style={{
        display: "block",
        padding: "16px",
        borderRadius: "var(--wompi-radius, 8px)",
        border: "1px solid var(--wompi-border, #cbd5e1)",
        backgroundColor: "var(--wompi-bg, #ffffff)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
        <span
          className={`wompi-badge ${badgeClass}`}
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          {isApproved ? (
            <CheckIcon size={14} />
          ) : isDeclined ? (
            <XIcon size={14} />
          ) : (
            <ClockIcon size={14} />
          )}
          <span>{label}</span>
        </span>
        {effectiveAuthCode && (
          <span style={{ fontSize: "0.75rem", color: "var(--wompi-text-muted, #64748b)" }}>
            {locale === "es" ? "Autorización" : "Authorization"}: {effectiveAuthCode}
          </span>
        )}
      </div>

      {effectiveMessage && (
        <p style={{ margin: "4px 0", fontSize: "0.875rem", color: "var(--wompi-text, #0f172a)" }}>
          {effectiveMessage}
        </p>
      )}

      {effectiveCardLast4 && (
        <span style={{ fontSize: "0.75rem", color: "var(--wompi-text-muted, #64748b)" }}>
          {locale === "es"
            ? `Tarjeta terminada en •••• ${effectiveCardLast4}`
            : `Card ending in •••• ${effectiveCardLast4}`}
        </span>
      )}
    </output>
  );
}
