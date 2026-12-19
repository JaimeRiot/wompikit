import type React from "react";
import { useWompiCheckout } from "../context/CheckoutContext.js";
import { ShoppingBagIcon, TrashIcon } from "./icons.js";

export function CartItemList() {
  const { items, updateQuantity, removeItem } = useWompiCheckout();

  if (items.length === 0) {
    return (
      <div
        style={{ textAlign: "center", padding: "2rem", color: "var(--wompi-checkout-text-muted)" }}
      >
        <p>El carrito está vacío.</p>
      </div>
    );
  }

  return (
    <div className="wompi-cart-list">
      {items.map((item) => (
        <div key={item.id} className="wompi-cart-item">
          {item.imageUrl ? (
            <img src={item.imageUrl} alt={item.name} className="wompi-cart-item-img" />
          ) : (
            <div className="wompi-cart-item-img" style={{ color: "var(--wompi-checkout-primary)" }}>
              <ShoppingBagIcon size={22} />
            </div>
          )}

          <div className="wompi-cart-item-details">
            <h4 className="wompi-cart-item-title">{item.name}</h4>
            <div className="wompi-cart-item-price">${item.unitPrice.toFixed(2)} c/u</div>
          </div>

          <div className="wompi-qty-controls">
            <button
              type="button"
              className="wompi-qty-btn"
              onClick={() => updateQuantity(item.id, item.quantity - 1)}
              aria-label={`Disminuir cantidad de ${item.name}`}
            >
              -
            </button>
            <span className="wompi-qty-val">{item.quantity}</span>
            <button
              type="button"
              className="wompi-qty-btn"
              onClick={() => updateQuantity(item.id, item.quantity + 1)}
              aria-label={`Aumentar cantidad de ${item.name}`}
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => removeItem(item.id)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "#ef4444",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "6px",
              borderRadius: "4px",
            }}
            aria-label={`Eliminar ${item.name}`}
          >
            <TrashIcon size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
