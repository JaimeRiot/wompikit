"use client";

import { CheckoutProvider, WompiCheckout } from "@wompikit/checkout";
import { WompiProvider } from "@wompikit/react";
import { useMemo } from "react";
import { createMockWompiClient } from "../lib/mock-client";
import { InfoIcon } from "./icons";

const DEMO_ITEMS = [
  {
    id: "prod-1",
    name: "Café de altura (Apaneca)",
    unitPrice: 16.5,
    quantity: 1,
    description: "Tueste medio artesanal, notas a chocolate y cítricos",
  },
  {
    id: "prod-2",
    name: "Taza de cerámica hecha a mano",
    unitPrice: 9.0,
    quantity: 2,
    description: "Diseño conmemorativo de El Salvador",
  },
];

const DEMO_SHIPPING = [
  {
    id: "std",
    name: "Envío estándar nacional (El Salvador)",
    amount: 3.5,
    estimatedDays: "24 a 48 horas hábiles",
  },
  {
    id: "express",
    name: "Envío express el mismo día (San Salvador)",
    amount: 6.0,
    estimatedDays: "Hoy antes de las 6:00 p. m.",
  },
];

export function CheckoutTab() {
  const client = useMemo(() => createMockWompiClient(), []);

  return (
    <div>
      <div className="notice notice-info" style={{ marginBottom: "1.25rem" }}>
        <InfoIcon size={18} />
        <div>
          <p>
            <strong>Pago guiado de demostración.</strong> Los pagos se simulan y no se realiza
            ningún cargo.
          </p>
          <p>
            Prueba el carrito con varios productos, aplica los cupones <strong>VERANO10</strong> (10
            % de descuento) o <strong>ENVIOGRATIS</strong> ($5 de descuento) y usa la tarjeta de
            prueba <code>4111 1111 1111 1111</code> con una fecha futura y el código{" "}
            <code>123</code>.
          </p>
          <p>
            Este entorno no tiene un servicio de pagos conectado: la aprobación es una simulación
            explícita y no se cobra ninguna tarjeta.
          </p>
        </div>
      </div>

      <WompiProvider client={client} locale="es">
        <CheckoutProvider
          initialItems={DEMO_ITEMS}
          shippingOptions={DEMO_SHIPPING}
          taxRate={0.13}
          currency="USD"
        >
          <WompiCheckout
            title="Café y artesanías de El Salvador"
            simulatePayment
            validateCoupon={async (code) => {
              if (code === "VERANO10") {
                return { code: "VERANO10", type: "percentage", value: 10 };
              }
              if (code === "ENVIOGRATIS") {
                return { code: "ENVIOGRATIS", type: "fixed", value: 5 };
              }
              return null;
            }}
          />
        </CheckoutProvider>
      </WompiProvider>
    </div>
  );
}
