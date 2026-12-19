import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { WompiProvider } from "../context/WompiContext.js";
import { WompiCardForm } from "./WompiCardForm.js";

describe("WompiCardForm Component", () => {
  it("renders all card input fields with accessible labels", () => {
    render(
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        <WompiCardForm />
      </WompiProvider>
    );

    expect(screen.getByLabelText(/Nombre en la tarjeta/i)).toBeDefined();
    expect(screen.getByLabelText(/Número de tarjeta/i)).toBeDefined();
    expect(screen.getByLabelText(/Vencimiento/i)).toBeDefined();
    expect(screen.getByLabelText(/Código CVV/i)).toBeDefined();

    const submitBtn = screen.getByRole("button", { name: /Tokenizar tarjeta/i });
    expect(submitBtn).toBeDefined();
    expect((submitBtn as HTMLButtonElement).disabled).toBe(true); // Form is initially invalid
  });

  it("detects card brand and enables submit button when valid", () => {
    render(
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        <WompiCardForm />
      </WompiProvider>
    );

    const holderInput = screen.getByLabelText(/Nombre en la tarjeta/i);
    const cardInput = screen.getByLabelText(/Número de tarjeta/i);
    const expiryInput = screen.getByLabelText(/Vencimiento/i);
    const cvvInput = screen.getByLabelText(/Código CVV/i);
    const submitBtn = screen.getByRole("button", { name: /Tokenizar tarjeta/i });

    // Fill valid card details
    fireEvent.change(holderInput, { target: { value: "Carlos Martínez" } });
    fireEvent.change(cardInput, { target: { value: "4111 1111 1111 1111" } });
    fireEvent.change(expiryInput, { target: { value: "12/28" } });
    fireEvent.change(cvvInput, { target: { value: "123" } });

    // Brand should show Visa
    expect(screen.getByText(/Visa/i)).toBeDefined();

    // Submit button should become enabled
    expect((submitBtn as HTMLButtonElement).disabled).toBe(false);
  });
});
