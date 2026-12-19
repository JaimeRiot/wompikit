import type { TransactionDetail } from "@wompikit/types";
import type React from "react";
import { useEffect, useState } from "react";
import { useTransactionStatus } from "../hooks/useTransactionStatus.js";
import { WompiStatus } from "./WompiStatus.js";

export interface WompiRedirectHandlerProps {
  onApproved?: ((transaction: TransactionDetail) => void) | undefined;
  onDeclined?: ((transaction: TransactionDetail) => void) | undefined;
  loadingFallback?: React.ReactNode | undefined;
}

/**
 * Renders the result of a payment after Wompi redirects the payer back.
 *
 * It reads the transaction id from the URL (`idTransaccion`, `IdTransaccion` or
 * `id_transaccion`) and re-fetches the transaction from the API, which is a
 * trustworthy source on its own.
 *
 * SECURITY: this component does **not** validate the `hash` query parameter
 * Wompi appends to the redirect URL — doing so requires the application's API
 * Secret, which must never reach the browser. Validate it server-side with
 * `verifyRedirectHash()` / `assertRedirectHash()` from `@wompikit/webhooks`
 * before trusting any other parameter (amount, status, authorization code) that
 * you did not fetch from the API.
 */

export function WompiRedirectHandler({
  onApproved,
  onDeclined,
  loadingFallback,
}: WompiRedirectHandlerProps) {
  const [transactionId, setTransactionId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const id =
      params.get("id_transaccion") || params.get("idTransaccion") || params.get("IdTransaccion");
    if (id) {
      setTransactionId(id);
    }
  }, []);

  const { transaction, isLoading, error } = useTransactionStatus({
    idTransaccion: transactionId ?? undefined,
    onSuccess: onApproved,
    onDecline: onDeclined,
  });

  if (!transactionId) {
    return (
      <output
        style={{ display: "block", padding: "16px", color: "var(--wompi-text-muted, #64748b)" }}
      >
        No se encontró el identificador de la transacción en la dirección.
      </output>
    );
  }

  if (isLoading) {
    return (
      loadingFallback ?? (
        <output style={{ display: "block", padding: "20px", textAlign: "center" }}>
          <p>Verificando el estado del pago con Wompi…</p>
        </output>
      )
    );
  }

  if (error) {
    return (
      <div role="alert" style={{ padding: "16px", color: "var(--wompi-error, #b42318)" }}>
        No se pudo verificar la transacción. Intenta de nuevo.
      </div>
    );
  }

  return <WompiStatus transaction={transaction} />;
}
