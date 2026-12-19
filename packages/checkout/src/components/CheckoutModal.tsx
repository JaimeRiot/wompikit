import type React from "react";
import { useEffect } from "react";
import { WompiCheckout, type WompiCheckoutProps } from "./WompiCheckout.js";
import { XIcon } from "./icons.js";

export interface CheckoutModalProps extends WompiCheckoutProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CheckoutModal({ isOpen, onClose, ...checkoutProps }: CheckoutModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    // biome-ignore lint/a11y/useSemanticElements: Modal overlay container
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ventana de pago"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        boxSizing: "border-box",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          width: "100%",
          maxWidth: "1000px",
          maxHeight: "90vh",
          overflowY: "auto",
          position: "relative",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ventana de pago"
          style={{
            position: "absolute",
            top: "16px",
            right: "16px",
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "#64748b",
            width: "44px",
            height: "44px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "8px",
            borderRadius: "50%",
            zIndex: 10,
          }}
        >
          <XIcon size={18} />
        </button>

        <WompiCheckout {...checkoutProps} />
      </div>
    </div>
  );
}
