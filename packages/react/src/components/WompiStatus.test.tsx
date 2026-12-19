import { render, screen } from "@testing-library/react";
import type { TransactionDetail } from "@wompikit/types";
import React from "react";
import { describe, expect, it } from "vitest";
import { WompiProvider } from "../context/WompiContext.js";
import { WompiStatus } from "./WompiStatus.js";

describe("WompiStatus Component", () => {
  it("renders approved transaction details with authorization code", () => {
    const mockApprovedTx: TransactionDetail = {
      idTransaccion: "tx_123",
      monto: 2500,
      montoOriginal: 2500,
      formaPago: 0,
      resultadoTransaccion: 0,
      fechaTransaccion: "2026-09-16T12:00:00Z",
      esReal: true,
      esAprobada: true,
      codigoAutorizacion: "AUTH9988",
      mensaje: null,
      idExterno: null,
    };

    render(
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        <WompiStatus
          transaction={mockApprovedTx}
          cardLast4="4242"
          message="Transacción aprobada por banco emisor"
        />
      </WompiProvider>
    );

    expect(screen.getByText(/Pago Aprobado/i)).toBeDefined();
    expect(screen.getByText(/AUTH9988/i)).toBeDefined();
    expect(screen.getByText(/•••• 4242/i)).toBeDefined();
    expect(screen.getByText(/Transacción aprobada por banco emisor/i)).toBeDefined();
  });

  it("renders declined transaction details", () => {
    const mockDeclinedTx: TransactionDetail = {
      idTransaccion: "tx_999",
      monto: 2500,
      montoOriginal: 2500,
      formaPago: 0,
      resultadoTransaccion: 1,
      fechaTransaccion: "2026-09-16T12:00:00Z",
      esReal: true,
      esAprobada: false,
      codigoAutorizacion: null,
      mensaje: "Fondos insuficientes",
      idExterno: null,
    };

    render(
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        <WompiStatus transaction={mockDeclinedTx} message="Fondos insuficientes" />
      </WompiProvider>
    );

    expect(screen.getByText(/Pago No Procesado/i)).toBeDefined();
    expect(screen.getByText(/Fondos insuficientes/i)).toBeDefined();
  });

  it("renders a transaction whose resultadoTransaccion is a string (live API shape)", () => {
    const mockApprovedTx: TransactionDetail = {
      idTransaccion: "tx_456",
      monto: 1.5,
      montoOriginal: 1.5,
      formaPago: "PagoNormal",
      resultadoTransaccion: "ExitosaAprobada",
      fechaTransaccion: "2026-09-27T12:00:00Z",
      esReal: true,
      esAprobada: true,
      codigoAutorizacion: "AUTH1234",
      mensaje: null,
      idExterno: null,
    };

    render(
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        <WompiStatus transaction={mockApprovedTx} />
      </WompiProvider>
    );

    expect(screen.getByText(/Pago Aprobado/i)).toBeDefined();
    expect(screen.getByText(/AUTH1234/i)).toBeDefined();
  });
});
