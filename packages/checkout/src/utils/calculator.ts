import { toCents, toDecimal } from "@wompikit/core";
import type { CartItem, CheckoutSummaryData, Coupon, ShippingOption } from "../types.js";

export interface CalculateSummaryParams {
  items: CartItem[];
  coupon?: Coupon | null | undefined;
  shipping?: ShippingOption | null | undefined;
  taxRate?: number | undefined;
  currency?: string | undefined;
}

/**
 * Calculates the complete checkout breakdown using strict integer cents arithmetic
 * to eliminate JavaScript IEEE-754 floating point rounding errors.
 */
export function calculateCheckoutSummary({
  items,
  coupon,
  shipping,
  taxRate = 0,
  currency = "USD",
}: CalculateSummaryParams): CheckoutSummaryData {
  // 1. Subtotal calculation
  let subtotalCents = 0;
  for (const item of items) {
    if (item.quantity > 0) {
      const unitCents = toCents(item.unitPrice);
      subtotalCents += unitCents * item.quantity;
    }
  }

  // 2. Coupon discount calculation
  let discountCents = 0;
  if (coupon && subtotalCents > 0) {
    const minSpendCents = coupon.minOrderAmount !== undefined ? toCents(coupon.minOrderAmount) : 0;
    if (subtotalCents >= minSpendCents) {
      if (coupon.type === "percentage") {
        const rawDiscount = Math.round((subtotalCents * coupon.value) / 100);
        if (coupon.maxDiscount !== undefined) {
          const maxDiscountCents = toCents(coupon.maxDiscount);
          discountCents = Math.min(rawDiscount, maxDiscountCents);
        } else {
          discountCents = rawDiscount;
        }
      } else if (coupon.type === "fixed") {
        discountCents = toCents(coupon.value);
      }
      // Discount cannot exceed subtotal
      discountCents = Math.min(discountCents, subtotalCents);
    }
  }

  // 3. Shipping calculation
  const shippingCents = shipping ? toCents(shipping.amount) : 0;

  // 4. Tax calculation (applied on discounted taxable base)
  const taxableBaseCents = Math.max(0, subtotalCents - discountCents);
  const taxCents = taxRate > 0 ? Math.round(taxableBaseCents * taxRate) : 0;

  // 5. Total
  const totalCents = taxableBaseCents + shippingCents + taxCents;

  return {
    subtotal: toDecimal(subtotalCents),
    subtotalCents,
    discount: toDecimal(discountCents),
    discountCents,
    shipping: toDecimal(shippingCents),
    shippingCents,
    tax: toDecimal(taxCents),
    taxCents,
    total: toDecimal(totalCents),
    totalCents,
    currency,
  };
}
