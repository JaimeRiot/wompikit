import { WompiCardForm, WompiStatus } from "@wompikit/react";
import type { TokenizeCardOutput, TransactionResult } from "@wompikit/types";
import { useState } from "react";
import { useWompiCheckout } from "../context/CheckoutContext.js";
import type { Coupon } from "../types.js";
import { CheckoutProgress } from "./CheckoutProgress.js";
import { CheckoutSummary } from "./CheckoutSummary.js";
import { CustomerForm } from "./CustomerForm.js";

export interface WompiCheckoutProps {
  /**
   * Real payment handler: receives the tokenized card and must charge the
   * transaction through your backend. When it is missing, the checkout fails
   * visibly instead of approving a fake payment.
   */
  onProcessPayment?: (params: {
    token: TokenizeCardOutput;
    total: number;
    customerEmail: string;
  }) => Promise<{ success: boolean; authCode?: string; message?: string }>;
  /**
   * Opt-in simulation for demos and tests. Only when this flag is `true` (and
   * no `onProcessPayment` handler is provided) the checkout approves a
   * simulated payment, and the confirmation screen is labelled as simulated.
   * Defaults to `false`: without a handler and without this flag the checkout
   * reports an error and never shows a success state.
   */
  simulatePayment?: boolean;
  validateCoupon?: (code: string) => Promise<Coupon | null> | Coupon | null | undefined;
  title?: string | undefined;
  logoUrl?: string | undefined;
  className?: string | undefined;
}

const MISSING_PAYMENT_HANDLER_MESSAGE =
  "No se pudo procesar el pago. El comercio no tiene habilitado el cobro.";

export function WompiCheckout({
  onProcessPayment,
  simulatePayment = false,
  validateCoupon,
  title,
  logoUrl,
  className,
}: WompiCheckoutProps) {
  const { step, prevStep, setStep, summary, customerInfo, setIsProcessing } = useWompiCheckout();

  const [paymentResult, setPaymentResult] = useState<{
    status: TransactionResult;
    authCode?: string | undefined;
    message?: string | undefined;
    cardLast4?: string | undefined;
    simulated?: boolean | undefined;
  } | null>(null);

  const handleCardSuccess = async (token: TokenizeCardOutput) => {
    setIsProcessing(true);
    // Wompi returns a masked card number; keep only its last four digits.
    const cardLast4 = token.tarjetaEnmascarada?.replace(/\D/g, "").slice(-4) || "••••";
    try {
      if (onProcessPayment) {
        const res = await onProcessPayment({
          token,
          total: summary.total,
          customerEmail: customerInfo.email,
        });

        if (res.success) {
          setPaymentResult({
            status: "ExitosaAprobada",
            authCode: res.authCode ?? "AUTH-OK",
            message: res.message ?? "Pago aprobado.",
            cardLast4,
            simulated: false,
          });
        } else {
          setPaymentResult({
            status: "ExitosaDeclinada",
            message: res.message ?? "El pago fue rechazado por el banco emisor.",
            cardLast4,
            simulated: false,
          });
        }
      } else if (simulatePayment) {
        // Explicit opt-in for demos and tests: never enabled by default.
        setPaymentResult({
          status: "ExitosaAprobada",
          authCode: `SIM-${Math.floor(100000 + Math.random() * 900000)}`,
          message: "Pago de prueba aprobado. No se realizó ningún cargo.",
          cardLast4,
          simulated: true,
        });
      } else {
        // No real handler and no explicit simulation: fail visibly instead of
        // silently approving a fake payment.
        setPaymentResult({
          status: "Fallida",
          message: MISSING_PAYMENT_HANDLER_MESSAGE,
          cardLast4,
          simulated: false,
        });
      }
      setStep("confirmation");
    } catch (err: unknown) {
      setPaymentResult({
        status: "Fallida",
        message:
          err instanceof Error ? err.message : "No se pudo procesar el pago. Intenta de nuevo.",
      });
      setStep("confirmation");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className={`wompi-checkout-container ${className ?? ""}`}>
      {/* Main Flow Column */}
      <main className="wompi-checkout-main">
        {/* Merchant Header */}
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          {logoUrl && (
            <img src={logoUrl} alt="Logo" style={{ maxHeight: "36px", objectFit: "contain" }} />
          )}
          <h1 style={{ fontSize: "1.4rem", fontWeight: 700, margin: 0 }}>
            {title ?? "Finalizar compra"}
          </h1>
        </div>

        <CheckoutProgress />

        <div className="wompi-checkout-card">
          {step === "shipping" && <CustomerForm />}

          {step === "payment" && (
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "1rem",
                }}
              >
                <h3 style={{ fontSize: "1.1rem", fontWeight: 600, margin: 0 }}>Método de pago</h3>
                <button
                  type="button"
                  onClick={prevStep}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--wompi-checkout-primary)",
                    cursor: "pointer",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                  }}
                >
                  ← Modificar envío
                </button>
              </div>

              <div
                style={{
                  padding: "0.75rem",
                  backgroundColor: "var(--wk-surface-alt, #e9eff8)",
                  color: "var(--wk-text, #0c1b33)",
                  borderRadius: "6px",
                  fontSize: "0.85rem",
                  marginBottom: "1.25rem",
                }}
              >
                <div>
                  <strong>Entregar a:</strong> {customerInfo.name} ({customerInfo.email})
                </div>
                <div>
                  <strong>Dirección:</strong> {customerInfo.address},{" "}
                  {customerInfo.city ? `${customerInfo.city}, ` : ""}
                  {customerInfo.department}
                </div>
              </div>

              {simulatePayment && !onProcessPayment && (
                <output
                  style={{
                    display: "block",
                    padding: "0.6rem 0.75rem",
                    marginBottom: "1rem",
                    backgroundColor: "var(--wk-warning-bg, #eceafd)",
                    border:
                      "1px solid color-mix(in srgb, var(--wk-warning, #5b4bd6) 35%, transparent)",
                    borderRadius: "6px",
                    color: "var(--wk-warning-fg, #4030a8)",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                  }}
                >
                  Modo de prueba: los pagos se simulan y no se realiza ningún cargo real.
                </output>
              )}

              <WompiCardForm
                onSuccess={handleCardSuccess}
                onError={(err) => {
                  setPaymentResult({
                    status: "Fallida",
                    message: err.message,
                  });
                }}
                submitText={`Pagar $${summary.total.toFixed(2)} ${summary.currency}`}
              />
            </div>
          )}

          {step === "confirmation" && (
            <div style={{ textAlign: "center", padding: "1rem 0" }}>
              {paymentResult?.simulated && (
                <output
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    marginBottom: "1rem",
                    padding: "0.35rem 0.85rem",
                    borderRadius: "9999px",
                    backgroundColor: "var(--wk-warning-bg, #eceafd)",
                    border:
                      "1px solid color-mix(in srgb, var(--wk-warning, #5b4bd6) 35%, transparent)",
                    color: "var(--wk-warning-fg, #4030a8)",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                  }}
                >
                  Simulación — sin cargo real
                </output>
              )}

              <WompiStatus
                status={paymentResult?.status}
                authCode={paymentResult?.authCode}
                cardLast4={paymentResult?.cardLast4}
                message={paymentResult?.message}
              />

              <div style={{ marginTop: "1.5rem" }}>
                <button
                  type="button"
                  onClick={() => setStep("shipping")}
                  style={{
                    padding: "0.75rem 1.5rem",
                    backgroundColor: "var(--wompi-checkout-primary)",
                    color: "var(--wompi-checkout-primary-contrast)",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Volver al comercio
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Order Summary Sidebar */}
      <CheckoutSummary validateCoupon={validateCoupon} />
    </div>
  );
}
