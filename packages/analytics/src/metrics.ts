import { calculatePlanPrice } from "@wompikit/billing";
import type { Plan, Subscription } from "@wompikit/billing";
import { toDecimal } from "@wompikit/core";
import type { MrrBreakdown, RevenueMetrics } from "./types.js";

/**
 * Computes monthly normalized MRR cents for any plan given a quantity.
 */
export function calculatePlanMonthlyCents(plan: Plan, quantity = 1): number {
  const baseCycleCents = calculatePlanPrice(plan, quantity);
  const count = plan.intervalCount || 1;

  switch (plan.interval) {
    case "month":
      return Math.round(baseCycleCents / count);
    case "year":
      return Math.round(baseCycleCents / (12 * count));
    case "week":
      // 52 weeks in a year / 12 months = 4.3333... weeks/month
      return Math.round((baseCycleCents * 52) / (12 * count));
    case "day":
      // Standardized 30-day month
      return Math.round((baseCycleCents * 30) / count);
    default:
      return Math.round(baseCycleCents / count);
  }
}

/**
 * Normalizes any subscription's recurring cost into an exact monthly recurring revenue in integer cents.
 */
export function calculateSubscriptionMonthlyCents(subscription: Subscription, plan: Plan): number {
  if (subscription.status !== "active" && subscription.status !== "past_due") {
    return 0;
  }

  return calculatePlanMonthlyCents(plan, subscription.quantity);
}

export interface CalculateMetricsOptions {
  subscriptions: Subscription[];
  plans: Map<string, Plan> | Plan[];
  currency?: string | undefined;
  churnRate?: number | undefined; // optional pre-computed churn rate [0, 1]
}

/**
 * Computes high-precision SaaS revenue metrics (MRR, ARR, ARPU, LTV, Churn) using integer arithmetic.
 */
export function calculateRevenueMetrics(options: CalculateMetricsOptions): RevenueMetrics {
  const { subscriptions, plans, currency = "USD", churnRate = 0.05 } = options;

  const planMap = plans instanceof Map ? plans : new Map(plans.map((p) => [p.id, p]));

  let totalMrrCents = 0;
  let activeSubsCount = 0;
  const activeCustomerIds = new Set<string>();

  for (const sub of subscriptions) {
    if (sub.status === "active" || sub.status === "past_due") {
      const plan = planMap.get(sub.planId);
      if (plan) {
        const subMrr = calculateSubscriptionMonthlyCents(sub, plan);
        totalMrrCents += subMrr;
        activeSubsCount += 1;
        activeCustomerIds.add(sub.customerId);
      }
    }
  }

  const activeCustomersCount = activeCustomerIds.size;
  const arrCents = totalMrrCents * 12;

  const arpuCents = activeCustomersCount > 0 ? Math.round(totalMrrCents / activeCustomersCount) : 0;

  // Churn calculations
  const effectiveChurn = churnRate > 0 ? churnRate : 0.05;
  const ltvCents = Math.round(arpuCents / effectiveChurn);

  return {
    mrr: toDecimal(totalMrrCents),
    mrrCents: totalMrrCents,
    arr: toDecimal(arrCents),
    arrCents,
    activeSubscriptionsCount: activeSubsCount,
    activeCustomersCount,
    arpu: toDecimal(arpuCents),
    arpuCents,
    userChurnRate: churnRate,
    revenueChurnRate: churnRate, // Baseline parity or customized via breakdown
    ltv: toDecimal(ltvCents),
    ltvCents,
    currency,
  };
}

export interface ComputeMrrBreakdownParams {
  previousSubscriptions: Subscription[];
  currentSubscriptions: Subscription[];
  plans: Map<string, Plan> | Plan[];
}

/**
 * Computes the MRR Movement Waterfall (New, Expansion, Contraction, Churned, Net New MRR).
 */
export function calculateMrrBreakdown(params: ComputeMrrBreakdownParams): MrrBreakdown {
  const { previousSubscriptions, currentSubscriptions, plans } = params;
  const planMap = plans instanceof Map ? plans : new Map(plans.map((p) => [p.id, p]));

  const prevMap = new Map<string, number>();
  for (const sub of previousSubscriptions) {
    const plan = planMap.get(sub.planId);
    if (plan) {
      prevMap.set(sub.id, calculateSubscriptionMonthlyCents(sub, plan));
    }
  }

  const currMap = new Map<string, number>();
  for (const sub of currentSubscriptions) {
    const plan = planMap.get(sub.planId);
    if (plan) {
      currMap.set(sub.id, calculateSubscriptionMonthlyCents(sub, plan));
    }
  }

  let newMrrCents = 0;
  let expansionMrrCents = 0;
  let contractionMrrCents = 0;
  let churnedMrrCents = 0;

  // Detect New, Expansion, and Contraction
  for (const [subId, currentAmount] of currMap.entries()) {
    const prevAmount = prevMap.get(subId);
    if (prevAmount === undefined || prevAmount === 0) {
      if (currentAmount > 0) {
        newMrrCents += currentAmount;
      }
    } else if (currentAmount > prevAmount) {
      expansionMrrCents += currentAmount - prevAmount;
    } else if (currentAmount < prevAmount && currentAmount > 0) {
      contractionMrrCents += prevAmount - currentAmount;
    }
  }

  // Detect Churned MRR
  for (const [subId, prevAmount] of prevMap.entries()) {
    const currentAmount = currMap.get(subId) ?? 0;
    if (prevAmount > 0 && currentAmount === 0) {
      churnedMrrCents += prevAmount;
    }
  }

  const netNewMrrCents = newMrrCents + expansionMrrCents - contractionMrrCents - churnedMrrCents;

  return {
    newMrr: toDecimal(newMrrCents),
    newMrrCents,
    expansionMrr: toDecimal(expansionMrrCents),
    expansionMrrCents,
    contractionMrr: toDecimal(contractionMrrCents),
    contractionMrrCents,
    churnedMrr: toDecimal(churnedMrrCents),
    churnedMrrCents,
    netNewMrr: toDecimal(netNewMrrCents),
    netNewMrrCents,
  };
}
