import { fireEvent, render, screen } from "@testing-library/react";
import { WompiProvider } from "@wompikit/react";
import type { TokenizeCardOutput } from "@wompikit/types";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { CheckoutProvider } from "../context/CheckoutContext.js";
import type { CartItem } from "../types.js";
import { WompiCheckout, type WompiCheckoutProps } from "./WompiCheckout.js";

// The real card form tokenizes against the Wompi API; tests replace it with a
// button that immediately hands back a tokenized card.
vi.mock("@wompikit/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@wompikit/react")>();
  return {
    ...actual,
    WompiCardForm: ({
      onSuccess,
      submitText,
    }: {
      onSuccess?: (token: TokenizeCardOutput) => void;
      submitText?: string;
    }) => (
      <button
        type="button"
        onClick={() =>
          onSuccess?.({ token: "tok_test_123", tarjetaEnmascarada: "411111******1111" })
        }
      >
        {submitText ?? "Pagar"}
      </button>
    ),
  };
});

describe("WompiCheckout Component", () => {
  const sampleItems: CartItem[] = [
    { id: "1", name: "Suscripción Premium", unitPrice: 35.0, quantity: 1 },
  ];

  const renderComponent = (props: WompiCheckoutProps = {}) => {
    return render(
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        <CheckoutProvider initialItems={sampleItems}>
          <WompiCheckout {...props} />
        </CheckoutProvider>
      </WompiProvider>
    );
  };

  const goToPaymentStep = () => {
    fireEvent.change(screen.getByLabelText(/Nombre Completo/i), {
      target: { value: "Carlos Meléndez" },
    });
    fireEvent.change(screen.getByLabelText(/Correo Electrónico/i), {
      target: { value: "carlos@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Dirección de Entrega/i), {
      target: { value: "Colonia Escalón #123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continuar al Pago/i }));
  };

  const pay = () => {
    fireEvent.click(screen.getByRole("button", { name: /Pagar/i }));
  };

  it("renders checkout screen with order summary and shipping step", () => {
    renderComponent();

    expect(screen.getByText("Finalizar compra")).toBeDefined();
    expect(screen.getByText("Resumen del pedido")).toBeDefined();
    expect(screen.getByText("Suscripción Premium")).toBeDefined();
    expect(screen.getByText("Datos de contacto y envío")).toBeDefined();
    expect(screen.getByRole("button", { name: /Continuar al pago/i })).toBeDefined();
  });

  it("validates required fields before proceeding to payment step", () => {
    renderComponent();

    const continueBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    fireEvent.click(continueBtn);

    expect(screen.getByText(/Escribe tu nombre completo/i)).toBeDefined();
    expect(screen.getByText(/Escribe un correo electrónico válido/i)).toBeDefined();
  });

  it("proceeds to payment step when customer info is filled", () => {
    renderComponent();

    const nameInput = screen.getByLabelText(/Nombre Completo/i);
    const emailInput = screen.getByLabelText(/Correo Electrónico/i);
    const addressInput = screen.getByLabelText(/Dirección de Entrega/i);

    fireEvent.change(nameInput, { target: { value: "Carlos Meléndez" } });
    fireEvent.change(emailInput, { target: { value: "carlos@example.com" } });
    fireEvent.change(addressInput, { target: { value: "Colonia Escalón #123" } });

    const continueBtn = screen.getByRole("button", { name: /Continuar al pago/i });
    fireEvent.click(continueBtn);

    expect(screen.getByText("Método de pago")).toBeDefined();
    expect(screen.getByText(/Carlos Meléndez/i)).toBeDefined();
    expect(screen.getByText(/Colonia Escalón #123/i)).toBeDefined();
  });

  it("uses the onProcessPayment handler and shows the real approved result", async () => {
    const onProcessPayment = vi.fn().mockResolvedValue({
      success: true,
      authCode: "AUTH-REAL-777",
    });
    renderComponent({ onProcessPayment });

    goToPaymentStep();
    pay();

    expect(await screen.findByText("Pago aprobado")).toBeDefined();
    expect(screen.getByText(/AUTH-REAL-777/)).toBeDefined();
    expect(screen.queryByText(/Simulación/i)).toBeNull();
    expect(onProcessPayment).toHaveBeenCalledTimes(1);
    expect(onProcessPayment).toHaveBeenCalledWith(
      expect.objectContaining({ total: 35, customerEmail: "carlos@example.com" })
    );
  });

  it("fails visibly when no payment handler is provided and never fakes a success", async () => {
    renderComponent();

    goToPaymentStep();
    pay();

    expect(await screen.findByText("Pago no procesado")).toBeDefined();
    expect(screen.getByText(/no tiene habilitado el cobro/i)).toBeDefined();
    expect(screen.queryByText("Pago aprobado")).toBeNull();
  });

  it("simulates the payment only with the explicit simulatePayment opt-in, labelled as simulation", async () => {
    renderComponent({ simulatePayment: true });

    goToPaymentStep();
    expect(screen.getByText(/Modo de prueba: los pagos se simulan/i)).toBeDefined();

    pay();

    expect(await screen.findByText("Pago aprobado")).toBeDefined();
    expect(screen.getByText(/Simulación — sin cargo real/i)).toBeDefined();
    expect(screen.getByText(/SIM-\d{6}/)).toBeDefined();
  });
});
