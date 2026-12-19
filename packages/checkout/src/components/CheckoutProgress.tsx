import type React from "react";
import { useWompiCheckout } from "../context/CheckoutContext.js";
import type { CheckoutStep } from "../types.js";
import { CheckIcon } from "./icons.js";

const STEPS: { key: CheckoutStep; label: string; num: number }[] = [
  { key: "shipping", label: "Envío", num: 1 },
  { key: "payment", label: "Pago", num: 2 },
  { key: "confirmation", label: "Confirmación", num: 3 },
];

export function CheckoutProgress() {
  const { step } = useWompiCheckout();

  const getStepStatus = (stepKey: CheckoutStep) => {
    const stepOrder = ["cart", "shipping", "payment", "confirmation"];
    const currentIndex = stepOrder.indexOf(step);
    const targetIndex = stepOrder.indexOf(stepKey);

    if (targetIndex < currentIndex) return "completed";
    if (targetIndex === currentIndex) return "active";
    return "pending";
  };

  return (
    <nav className="wompi-checkout-progress" aria-label="Progreso del pago">
      {STEPS.map((s) => {
        const status = getStepStatus(s.key);
        return (
          <div
            key={s.key}
            className={`wompi-checkout-step-pill ${status}`}
            aria-current={status === "active" ? "step" : undefined}
          >
            <div className="wompi-checkout-step-num">
              {status === "completed" ? <CheckIcon size={12} /> : s.num}
            </div>
            <span>{s.label}</span>
          </div>
        );
      })}
    </nav>
  );
}
