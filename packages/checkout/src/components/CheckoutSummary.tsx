import { useWompiCheckout } from "../context/CheckoutContext.js";
import { CartItemList } from "./CartItemList.js";
import { CouponInput, type CouponInputProps } from "./CouponInput.js";
import { ShieldCheckIcon } from "./icons.js";

export interface CheckoutSummaryProps {
  validateCoupon?: CouponInputProps["validateCoupon"];
  showItemsList?: boolean | undefined;
}

export function CheckoutSummary({ validateCoupon, showItemsList = true }: CheckoutSummaryProps) {
  const { summary, selectedShipping } = useWompiCheckout();

  return (
    <aside className="wompi-checkout-card wompi-checkout-sidebar" aria-label="Resumen del pedido">
      <h3 style={{ fontSize: "1.1rem", fontWeight: 600, margin: "0 0 0.5rem 0" }}>
        Resumen del pedido
      </h3>

      {showItemsList && <CartItemList />}

      <CouponInput validateCoupon={validateCoupon} />

      <div
        style={{
          marginTop: "1.5rem",
          borderTop: "1px solid var(--wompi-checkout-border)",
          paddingTop: "1rem",
        }}
      >
        <div className="wompi-breakdown-row">
          <span style={{ color: "var(--wompi-checkout-text-muted)" }}>Subtotal</span>
          <span>${summary.subtotal.toFixed(2)}</span>
        </div>

        {summary.discount > 0 && (
          <div className="wompi-breakdown-row" style={{ color: "var(--wk-success-fg, #075c46)" }}>
            <span>Descuento aplicado</span>
            <span>-${summary.discount.toFixed(2)}</span>
          </div>
        )}

        <div className="wompi-breakdown-row">
          <span style={{ color: "var(--wompi-checkout-text-muted)" }}>
            Envío {selectedShipping ? `(${selectedShipping.name})` : ""}
          </span>
          <span>{summary.shipping === 0 ? "Gratis" : `$${summary.shipping.toFixed(2)}`}</span>
        </div>

        {summary.tax > 0 && (
          <div className="wompi-breakdown-row">
            <span style={{ color: "var(--wompi-checkout-text-muted)" }}>Impuestos (IVA)</span>
            <span>${summary.tax.toFixed(2)}</span>
          </div>
        )}

        <div className="wompi-breakdown-row total">
          <span>Total a pagar</span>
          <span>
            ${summary.total.toFixed(2)} {summary.currency}
          </span>
        </div>
      </div>

      {/* Trust & Security Badge */}
      <div
        style={{
          marginTop: "1rem",
          padding: "0.75rem",
          backgroundColor: "var(--wk-surface-alt, #e9eff8)",
          borderRadius: "8px",
          fontSize: "0.75rem",
          color: "var(--wompi-checkout-text-muted)",
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          border: "1px solid var(--wk-border, #d5dfed)",
        }}
      >
        <span
          style={{
            color: "var(--wk-success-fg, #075c46)",
            display: "inline-flex",
            alignItems: "center",
          }}
        >
          <ShieldCheckIcon size={20} />
        </span>
        <span>Pago protegido con cifrado de Wompi El Salvador.</span>
      </div>
    </aside>
  );
}
