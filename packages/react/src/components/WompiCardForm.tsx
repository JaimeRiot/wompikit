import type { TokenizeCardOutput } from "@wompikit/types";
import type React from "react";
import { useWompiContext } from "../context/WompiContext.js";
import { useWompiCard } from "../hooks/useWompiCard.js";

export interface WompiCardFormProps {
  onSuccess?: ((token: TokenizeCardOutput) => void) | undefined;
  onError?: ((error: Error) => void) | undefined;
  submitText?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
}

export function WompiCardForm({
  onSuccess,
  onError,
  submitText,
  className,
  disabled = false,
}: WompiCardFormProps) {
  const { locale } = useWompiContext();
  const card = useWompiCard();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || card.isLoading || !card.isValid) return;

    try {
      const token = await card.tokenize();
      onSuccess?.(token);
    } catch (err: unknown) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      onError?.(errorObj);
    }
  };

  const defaultSubmitText =
    submitText ??
    (locale === "es"
      ? card.isLoading
        ? "Tokenizando tarjeta…"
        : "Tokenizar tarjeta"
      : card.isLoading
        ? "Tokenizing card…"
        : "Tokenize card");

  return (
    <form
      onSubmit={handleSubmit}
      className={`wompi-card-form ${className ?? ""}`}
      noValidate
      aria-label={locale === "es" ? "Formulario de tarjeta" : "Card details form"}
    >
      <div className="wompi-form-group">
        <label htmlFor="wompi-cardholder" className="wompi-label">
          {locale === "es" ? "Nombre en la tarjeta" : "Name on card"}
        </label>
        <input
          id="wompi-cardholder"
          type="text"
          name="cardholderName"
          autoComplete="cc-name"
          placeholder={locale === "es" ? "Ej. Carlos Martínez" : "e.g. Jane Doe"}
          value={card.holderName}
          onChange={(e) => card.setHolderName(e.target.value)}
          disabled={disabled || card.isLoading}
          className={`wompi-input ${card.errors.holderName ? "wompi-input-error" : ""}`}
          aria-invalid={!!card.errors.holderName}
          aria-describedby={card.errors.holderName ? "wompi-cardholder-error" : undefined}
        />
        {card.errors.holderName && (
          <span id="wompi-cardholder-error" className="wompi-error-text" role="alert">
            {card.errors.holderName}
          </span>
        )}
      </div>

      <div className="wompi-form-group">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <label htmlFor="wompi-cardnumber" className="wompi-label">
            {locale === "es" ? "Número de tarjeta" : "Card number"}
          </label>
          <span
            style={{
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--wompi-primary)",
            }}
          >
            {card.brand.displayName}
          </span>
        </div>
        <input
          id="wompi-cardnumber"
          type="tel"
          name="cardNumber"
          autoComplete="cc-number"
          inputMode="numeric"
          placeholder="4111 1111 1111 1111"
          value={card.formattedCardNumber}
          onChange={(e) => card.setCardNumber(e.target.value)}
          disabled={disabled || card.isLoading}
          className={`wompi-input ${card.errors.cardNumber ? "wompi-input-error" : ""}`}
          aria-invalid={!!card.errors.cardNumber}
          aria-describedby={card.errors.cardNumber ? "wompi-cardnumber-error" : undefined}
        />
        {card.errors.cardNumber && (
          <span id="wompi-cardnumber-error" className="wompi-error-text" role="alert">
            {card.errors.cardNumber}
          </span>
        )}
      </div>

      <div className="wompi-form-row">
        <div className="wompi-form-group" style={{ flex: 1 }}>
          <label htmlFor="wompi-expiry" className="wompi-label">
            {locale === "es" ? "Vencimiento" : "Expiration date"}
          </label>
          <input
            id="wompi-expiry"
            type="tel"
            name="expiry"
            autoComplete="cc-exp"
            inputMode="numeric"
            placeholder="MM/AA"
            value={card.formattedExpiry}
            onChange={(e) => card.setExpiry(e.target.value)}
            disabled={disabled || card.isLoading}
            className={`wompi-input ${card.errors.expiry ? "wompi-input-error" : ""}`}
            aria-invalid={!!card.errors.expiry}
            aria-describedby={card.errors.expiry ? "wompi-expiry-error" : undefined}
          />
          {card.errors.expiry && (
            <span id="wompi-expiry-error" className="wompi-error-text" role="alert">
              {card.errors.expiry}
            </span>
          )}
        </div>

        <div className="wompi-form-group" style={{ flex: 1 }}>
          <label htmlFor="wompi-cvv" className="wompi-label">
            {locale === "es" ? "Código CVV" : "Security code (CVV)"}
          </label>
          <input
            id="wompi-cvv"
            type="password"
            name="cvv"
            autoComplete="cc-csc"
            inputMode="numeric"
            maxLength={card.brand.cvvLength}
            placeholder={card.brand.brand === "amex" ? "1234" : "123"}
            value={card.cvv}
            onChange={(e) => card.setCvv(e.target.value)}
            disabled={disabled || card.isLoading}
            className={`wompi-input ${card.errors.cvv ? "wompi-input-error" : ""}`}
            aria-invalid={!!card.errors.cvv}
            aria-describedby={card.errors.cvv ? "wompi-cvv-error" : undefined}
          />
          {card.errors.cvv && (
            <span id="wompi-cvv-error" className="wompi-error-text" role="alert">
              {card.errors.cvv}
            </span>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={disabled || !card.isValid || card.isLoading}
        className="wompi-btn"
        aria-busy={card.isLoading}
      >
        {card.isLoading && (
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: "14px",
              height: "14px",
              border: "2px solid currentColor",
              borderTopColor: "transparent",
              borderRadius: "50%",
              animation: "spin 0.6s linear infinite",
            }}
          />
        )}
        {defaultSubmitText}
      </button>
    </form>
  );
}
