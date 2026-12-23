import type React from "react";
import { useState } from "react";
import { useWompiCheckout } from "../context/CheckoutContext.js";
import { ShippingSelector } from "./ShippingSelector.js";

const EL_SALVADOR_DEPARTMENTS = [
  "Ahuachapán",
  "Cabañas",
  "Chalatenango",
  "Cuscatlán",
  "La Libertad",
  "La Paz",
  "La Unión",
  "Morazán",
  "San Miguel",
  "San Salvador",
  "San Vicente",
  "Santa Ana",
  "Sonsonate",
  "Usulután",
];

export function CustomerForm() {
  const { customerInfo, updateCustomerInfo, nextStep } = useWompiCheckout();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!customerInfo.name.trim()) {
      newErrors.name = "Escribe tu nombre completo.";
    }
    if (!customerInfo.email.trim() || !customerInfo.email.includes("@")) {
      newErrors.email = "Escribe un correo electrónico válido.";
    }
    if (!customerInfo.address?.trim()) {
      newErrors.address = "Escribe la dirección de entrega.";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    nextStep();
  };

  const inputStyle = (hasError?: boolean): React.CSSProperties => ({
    width: "100%",
    minHeight: "44px",
    padding: "0.625rem 0.75rem",
    border: `1px solid ${hasError ? "var(--wk-danger, #be123c)" : "var(--wompi-checkout-border)"}`,
    borderRadius: "6px",
    backgroundColor: "var(--wk-surface, #ffffff)",
    color: "var(--wk-text, #0c1b33)",
    fontSize: "1rem",
    marginTop: "4px",
    boxSizing: "border-box",
  });

  const errorStyle: React.CSSProperties = {
    display: "block",
    fontSize: "0.78rem",
    color: "var(--wk-danger, #be123c)",
    marginTop: "4px",
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h3 style={{ fontSize: "1.1rem", fontWeight: 600, marginBottom: "1rem" }}>
        Datos de contacto y envío
      </h3>

      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "1rem" }}>
        <div>
          <label style={{ fontSize: "0.875rem", fontWeight: 500 }} htmlFor="wompi-name">
            Nombre completo *
          </label>
          <input
            id="wompi-name"
            type="text"
            value={customerInfo.name}
            onChange={(e) => updateCustomerInfo({ name: e.target.value })}
            placeholder="Roberto Flores"
            style={inputStyle(!!errors.name)}
            autoComplete="name"
            aria-required="true"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "wompi-name-error" : undefined}
          />
          {errors.name && (
            <span id="wompi-name-error" role="alert" style={errorStyle}>
              {errors.name}
            </span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "1rem",
          }}
        >
          <div>
            <label style={{ fontSize: "0.875rem", fontWeight: 500 }} htmlFor="wompi-email">
              Correo electrónico *
            </label>
            <input
              id="wompi-email"
              type="email"
              value={customerInfo.email}
              onChange={(e) => updateCustomerInfo({ email: e.target.value })}
              placeholder="cliente@ejemplo.com"
              style={inputStyle(!!errors.email)}
              autoComplete="email"
              aria-required="true"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "wompi-email-error" : undefined}
            />
            {errors.email && (
              <span id="wompi-email-error" role="alert" style={errorStyle}>
                {errors.email}
              </span>
            )}
          </div>

          <div>
            <label style={{ fontSize: "0.875rem", fontWeight: 500 }} htmlFor="wompi-phone">
              Teléfono o WhatsApp
            </label>
            <input
              id="wompi-phone"
              type="tel"
              value={customerInfo.phone ?? ""}
              onChange={(e) => updateCustomerInfo({ phone: e.target.value })}
              placeholder="+503 7000-0000"
              style={inputStyle()}
              autoComplete="tel"
            />
          </div>
        </div>

        <div>
          <label style={{ fontSize: "0.875rem", fontWeight: 500 }} htmlFor="wompi-address">
            Dirección de entrega *
          </label>
          <input
            id="wompi-address"
            type="text"
            value={customerInfo.address ?? ""}
            onChange={(e) => updateCustomerInfo({ address: e.target.value })}
            placeholder="Calle, colonia, número de casa o referencia"
            style={inputStyle(!!errors.address)}
            autoComplete="street-address"
            aria-required="true"
            aria-invalid={!!errors.address}
            aria-describedby={errors.address ? "wompi-address-error" : undefined}
          />
          {errors.address && (
            <span id="wompi-address-error" role="alert" style={errorStyle}>
              {errors.address}
            </span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: "1rem",
          }}
        >
          <div>
            <label style={{ fontSize: "0.875rem", fontWeight: 500 }} htmlFor="wompi-dept">
              Departamento
            </label>
            <select
              id="wompi-dept"
              value={customerInfo.department ?? "San Salvador"}
              onChange={(e) => updateCustomerInfo({ department: e.target.value })}
              style={inputStyle()}
            >
              {EL_SALVADOR_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: "0.875rem", fontWeight: 500 }} htmlFor="wompi-city">
              Municipio o ciudad
            </label>
            <input
              id="wompi-city"
              type="text"
              value={customerInfo.city ?? ""}
              onChange={(e) => updateCustomerInfo({ city: e.target.value })}
              placeholder="Santa Tecla"
              style={inputStyle()}
            />
          </div>
        </div>
      </div>

      <ShippingSelector />

      <button
        type="submit"
        style={{
          width: "100%",
          minHeight: "44px",
          padding: "0.875rem",
          backgroundColor: "var(--wompi-checkout-primary)",
          color: "var(--wompi-checkout-primary-contrast)",
          border: "none",
          borderRadius: "8px",
          fontWeight: 700,
          fontSize: "1rem",
          cursor: "pointer",
          marginTop: "1.5rem",
        }}
      >
        Continuar al pago
      </button>
    </form>
  );
}
