import type React from "react";
import { useState } from "react";
import { useWompiCheckout } from "../context/CheckoutContext.js";
import type { Coupon } from "../types.js";
import { TagIcon, XIcon } from "./icons.js";

export interface CouponInputProps {
  validateCoupon?:
    | ((code: string) => Promise<Coupon | null> | Coupon | null | undefined)
    | undefined;
}

export function CouponInput({ validateCoupon }: CouponInputProps) {
  const { coupon, couponError, applyCoupon, removeCoupon, summary } = useWompiCheckout();
  const [inputCode, setInputCode] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const code = inputCode.trim().toUpperCase();
    if (!code) return;

    if (validateCoupon) {
      try {
        const found = await validateCoupon(code);
        if (!found) {
          setLocalError("El cupón no es válido o expiró.");
          return;
        }
        const applied = applyCoupon(found);
        if (applied) {
          setInputCode("");
        }
      } catch (_err) {
        setLocalError("No se pudo verificar el cupón. Intenta de nuevo.");
      }
    } else {
      // Default fallback demo coupons
      if (code === "DESCUENTO10") {
        applyCoupon({ code: "DESCUENTO10", type: "percentage", value: 10 });
        setInputCode("");
      } else if (code === "ENVIOGRATIS") {
        applyCoupon({ code: "ENVIOGRATIS", type: "fixed", value: 5 });
        setInputCode("");
      } else {
        setLocalError("Cupón no reconocido.");
      }
    }
  };

  if (coupon) {
    return (
      <div style={{ marginTop: "1rem" }}>
        <div
          className="wompi-coupon-badge"
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <TagIcon size={14} />
          <span>{coupon.code}</span>
          <span style={{ fontWeight: 400 }}>(-${summary.discount.toFixed(2)})</span>
          <button
            type="button"
            onClick={removeCoupon}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--wk-success-fg, #075c46)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "2px",
              marginLeft: "2px",
            }}
            aria-label="Quitar cupón"
          >
            <XIcon size={12} />
          </button>
        </div>
      </div>
    );
  }

  const errorMessage = localError ?? couponError;

  return (
    <div style={{ marginTop: "1rem" }}>
      <form onSubmit={handleApply} className="wompi-coupon-box">
        <input
          type="text"
          value={inputCode}
          onChange={(e) => {
            setInputCode(e.target.value);
            if (localError) setLocalError(null);
          }}
          placeholder="Código de cupón"
          className="wompi-coupon-input"
          aria-label="Código de cupón"
        />
        <button
          type="submit"
          disabled={!inputCode.trim()}
          style={{
            padding: "0.5rem 1rem",
            backgroundColor: "var(--wompi-checkout-primary)",
            color: "var(--wompi-checkout-primary-contrast)",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "0.875rem",
            opacity: inputCode.trim() ? 1 : 0.6,
          }}
        >
          Aplicar
        </button>
      </form>
      {errorMessage && (
        <p
          role="alert"
          style={{ margin: "6px 0 0 0", fontSize: "0.8rem", color: "var(--wk-danger, #be123c)" }}
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
