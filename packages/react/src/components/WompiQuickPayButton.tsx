import { toDecimal } from "@wompikit/core";
import React from "react";
import { useWompiContext } from "../context/WompiContext.js";

import { ZapIcon } from "./icons.js";

export interface WompiQuickPayButtonProps {
  amount: number;
  text?: string | undefined;
  onClick?: (() => void) | undefined;
  disabled?: boolean | undefined;
  isLoading?: boolean | undefined;
  className?: string | undefined;
}

export function WompiQuickPayButton({
  amount,
  text,
  onClick,
  disabled = false,
  isLoading = false,
  className,
}: WompiQuickPayButtonProps) {
  const { locale } = useWompiContext();
  const formattedPrice = `$${amount.toFixed(2)}`;

  const defaultText =
    text ?? (locale === "es" ? `Pago rápido • ${formattedPrice}` : `Quick pay • ${formattedPrice}`);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      className={`wompi-btn ${className ?? ""}`}
      style={{
        backgroundColor: "var(--wompi-primary)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
      }}
    >
      {isLoading ? (
        <span
          aria-hidden="true"
          style={{
            display: "inline-block",
            width: "14px",
            height: "14px",
            border: "2px solid #ffffff",
            borderTopColor: "transparent",
            borderRadius: "50%",
            animation: "spin 0.6s linear infinite",
          }}
        />
      ) : (
        <ZapIcon size={16} />
      )}
      <span>{defaultText}</span>
    </button>
  );
}
