import { toDecimal } from "@wompikit/core";
import type { Plan, ProrationPreview } from "./types.js";

export interface CalculateProrationParams {
  currentPlan: Plan;
  newPlan: Plan;
  currentQuantity?: number | undefined;
  newQuantity?: number | undefined;
  periodStart: Date | string | number;
  periodEnd: Date | string | number;
  changeDate?: Date | string | number | undefined;
}

/**
 * Calculates the exact price in integer cents for a plan based on its pricing model and quantity.
 */
export function calculatePlanPrice(plan: Plan, quantity = 1): number {
  if (quantity < 1) {
    throw new Error("Quantity must be at least 1");
  }

  const baseCents = plan.amountCents || Math.round(plan.amount * 100);

  switch (plan.pricingModel) {
    case "flat":
      return baseCents;

    case "per_seat":
      return baseCents * quantity;

    case "tiered": {
      if (!plan.tiers || plan.tiers.length === 0) {
        return baseCents * quantity;
      }

      let totalCents = 0;
      let remainingUnits = quantity;
      let previousThreshold = 0;

      for (const tier of plan.tiers) {
        if (remainingUnits <= 0) break;
        const tierLimit = tier.upTo !== null ? tier.upTo - previousThreshold : remainingUnits;
        const unitsInThisTier = Math.min(remainingUnits, tierLimit);

        const tierUnitCostCents = Math.round(tier.unitAmount * 100);
        const tierFlatCostCents = tier.flatAmount ? Math.round(tier.flatAmount * 100) : 0;

        totalCents += unitsInThisTier * tierUnitCostCents + tierFlatCostCents;
        remainingUnits -= unitsInThisTier;

        if (tier.upTo !== null) {
          previousThreshold = tier.upTo;
        }
      }

      return totalCents;
    }

    case "usage":
      // Base fee; usage tiers/metered units are billed separately
      return baseCents;

    default:
      return baseCents;
  }
}

/**
 * Calculates proration amounts when a subscription plan or quantity changes mid-billing cycle.
 * All computations use integer cents to avoid floating point issues.
 */
export function calculateProration(params: CalculateProrationParams): ProrationPreview {
  const {
    currentPlan,
    newPlan,
    currentQuantity = 1,
    newQuantity = currentQuantity,
    periodStart,
    periodEnd,
    changeDate = new Date(),
  } = params;

  const startMs = new Date(periodStart).getTime();
  const endMs = new Date(periodEnd).getTime();
  const changeMs = new Date(changeDate).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs) || Number.isNaN(changeMs)) {
    throw new Error("Invalid date provided for proration calculation");
  }

  if (endMs <= startMs) {
    throw new Error("periodEnd must be strictly greater than periodStart");
  }

  const totalDurationMs = endMs - startMs;

  let remainingRatio = 0;
  if (changeMs <= startMs) {
    // Change is effective from the beginning of the period
    remainingRatio = 1;
  } else if (changeMs >= endMs) {
    // Change is after period end, no proration in this cycle
    remainingRatio = 0;
  } else {
    const remainingMs = endMs - changeMs;
    remainingRatio = remainingMs / totalDurationMs;
  }

  const oldTotalCents = calculatePlanPrice(currentPlan, currentQuantity);
  const newTotalCents = calculatePlanPrice(newPlan, newQuantity);

  const unusedAmountCents = Math.round(oldTotalCents * remainingRatio);
  const newAmountCents = Math.round(newTotalCents * remainingRatio);
  const netAmountDueCents = newAmountCents - unusedAmountCents;

  return {
    unusedAmount: toDecimal(unusedAmountCents),
    unusedAmountCents,
    newAmount: toDecimal(newAmountCents),
    newAmountCents,
    netAmountDue: toDecimal(netAmountDueCents),
    netAmountDueCents,
    prorationDate: new Date(changeMs).toISOString(),
  };
}
