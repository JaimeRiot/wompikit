import type React from "react";
import { useWompiCheckout } from "../context/CheckoutContext.js";

export function ShippingSelector() {
  const { shippingOptions, selectedShipping, selectShipping } = useWompiCheckout();

  if (shippingOptions.length === 0) {
    return null;
  }

  return (
    <div style={{ marginTop: "1rem" }}>
      <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "0.75rem" }}>
        Método de entrega
      </h3>
      <div role="radiogroup" aria-label="Métodos de entrega">
        {shippingOptions.map((option) => {
          const isSelected = selectedShipping?.id === option.id;
          return (
            <label
              key={option.id}
              className={`wompi-shipping-option ${isSelected ? "selected" : ""}`}
              style={{ display: "flex", cursor: "pointer" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <input
                  type="radio"
                  name="wompi-shipping"
                  value={option.id}
                  checked={isSelected}
                  onChange={() => selectShipping(option.id)}
                  style={{ accentColor: "var(--wompi-checkout-primary)" }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.95rem" }}>{option.name}</div>
                  {option.estimatedDays && (
                    <div style={{ fontSize: "0.8rem", color: "var(--wompi-checkout-text-muted)" }}>
                      Tiempo estimado: {option.estimatedDays}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                {option.amount === 0 ? "Gratis" : `$${option.amount.toFixed(2)}`}
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}
