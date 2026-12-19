import { describe, expect, it } from "vitest";
import type { CartItem, Coupon, ShippingOption } from "../types.js";
import { calculateCheckoutSummary } from "./calculator.js";

describe("calculateCheckoutSummary", () => {
  const sampleItems: CartItem[] = [
    { id: "item-1", name: "Camisa Oxford", unitPrice: 25.5, quantity: 2 }, // 51.00
    { id: "item-2", name: "Calcetines", unitPrice: 4.99, quantity: 3 }, // 14.97
  ];
  // Subtotal = 51.00 + 14.97 = 65.97

  it("calculates subtotal accurately without discounts or shipping", () => {
    const summary = calculateCheckoutSummary({ items: sampleItems });
    expect(summary.subtotal).toBe(65.97);
    expect(summary.subtotalCents).toBe(6597);
    expect(summary.discount).toBe(0);
    expect(summary.shipping).toBe(0);
    expect(summary.tax).toBe(0);
    expect(summary.total).toBe(65.97);
    expect(summary.totalCents).toBe(6597);
  });

  it("applies percentage coupon discount", () => {
    const coupon: Coupon = {
      code: "VERANO10",
      type: "percentage",
      value: 10, // 10% of 65.97 = 6.597 -> 6.60 (660 cents)
    };

    const summary = calculateCheckoutSummary({ items: sampleItems, coupon });
    expect(summary.discountCents).toBe(660);
    expect(summary.discount).toBe(6.6);
    expect(summary.totalCents).toBe(6597 - 660);
    expect(summary.total).toBe(59.37);
  });

  it("respects maxDiscount cap on percentage coupon", () => {
    const coupon: Coupon = {
      code: "SUPER50",
      type: "percentage",
      value: 50, // 50% would be 32.99
      maxDiscount: 10.0, // capped at 10.00
    };

    const summary = calculateCheckoutSummary({ items: sampleItems, coupon });
    expect(summary.discount).toBe(10.0);
    expect(summary.discountCents).toBe(1000);
    expect(summary.total).toBe(55.97);
  });

  it("respects minOrderAmount requirement", () => {
    const coupon: Coupon = {
      code: "VIP100",
      type: "fixed",
      value: 20.0,
      minOrderAmount: 100.0, // items total 65.97 < 100.00
    };

    const summary = calculateCheckoutSummary({ items: sampleItems, coupon });
    expect(summary.discount).toBe(0);
    expect(summary.total).toBe(65.97);
  });

  it("applies fixed coupon discount without exceeding subtotal", () => {
    const coupon: Coupon = {
      code: "GRATIS",
      type: "fixed",
      value: 100.0, // more than subtotal 65.97
    };

    const summary = calculateCheckoutSummary({ items: sampleItems, coupon });
    expect(summary.discount).toBe(65.97);
    expect(summary.discountCents).toBe(6597);
    expect(summary.total).toBe(0);
  });

  it("calculates shipping and tax (IVA 13% El Salvador)", () => {
    const shipping: ShippingOption = {
      id: "std",
      name: "Envío Estándar",
      amount: 3.5,
    };

    // Tax rate 13% on 65.97: 6597 * 0.13 = 857.61 -> 858 cents ($8.58)
    const summary = calculateCheckoutSummary({
      items: sampleItems,
      shipping,
      taxRate: 0.13,
    });

    expect(summary.subtotal).toBe(65.97);
    expect(summary.shipping).toBe(3.5);
    expect(summary.shippingCents).toBe(350);
    expect(summary.taxCents).toBe(858);
    expect(summary.tax).toBe(8.58);
    // Total = 6597 + 350 + 858 = 7805 cents ($78.05)
    expect(summary.totalCents).toBe(7805);
    expect(summary.total).toBe(78.05);
  });
});
