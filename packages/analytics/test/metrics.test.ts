import type { Plan, Subscription } from "@wompikit/billing";
import { describe, expect, it } from "vitest";
import {
  calculateMrrBreakdown,
  calculateRevenueMetrics,
  calculateSubscriptionMonthlyCents,
} from "../src/metrics.js";

const monthlyPlan: Plan = {
  id: "plan_monthly",
  name: "Pro Monthly",
  interval: "month",
  intervalCount: 1,
  amount: 50,
  amountCents: 5000,
  currency: "USD",
  pricingModel: "flat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const annualPlan: Plan = {
  id: "plan_annual",
  name: "Pro Annual",
  interval: "year",
  intervalCount: 1,
  amount: 600,
  amountCents: 60000,
  currency: "USD",
  pricingModel: "flat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("Analytics Revenue Metrics Engine", () => {
  describe("calculateSubscriptionMonthlyCents", () => {
    it("normalizes monthly subscription correctly", () => {
      const sub: Subscription = {
        id: "sub_1",
        customerId: "cus_1",
        planId: monthlyPlan.id,
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2026-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      expect(calculateSubscriptionMonthlyCents(sub, monthlyPlan)).toBe(5000);
    });

    it("normalizes annual subscription dividing by 12 months", () => {
      const sub: Subscription = {
        id: "sub_2",
        customerId: "cus_2",
        planId: annualPlan.id,
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2027-01-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      // 60000 cents / 12 = 5000 cents ($50/mo MRR)
      expect(calculateSubscriptionMonthlyCents(sub, annualPlan)).toBe(5000);
    });

    it("returns 0 for canceled subscriptions", () => {
      const sub: Subscription = {
        id: "sub_canceled",
        customerId: "cus_1",
        planId: monthlyPlan.id,
        status: "canceled",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2026-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      expect(calculateSubscriptionMonthlyCents(sub, monthlyPlan)).toBe(0);
    });
  });

  describe("calculateRevenueMetrics", () => {
    it("computes accurate MRR, ARR, ARPU, and LTV", () => {
      const sub1: Subscription = {
        id: "sub_1",
        customerId: "cus_1",
        planId: monthlyPlan.id,
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2026-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      const sub2: Subscription = {
        id: "sub_2",
        customerId: "cus_2",
        planId: annualPlan.id,
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2027-01-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      const metrics = calculateRevenueMetrics({
        subscriptions: [sub1, sub2],
        plans: [monthlyPlan, annualPlan],
        churnRate: 0.05, // 5% monthly churn
      });

      // Total MRR = 5000 + 5000 = 10000 cents ($100)
      expect(metrics.mrrCents).toBe(10000);
      expect(metrics.mrr).toBe(100);

      // ARR = $100 * 12 = $1200 (120000 cents)
      expect(metrics.arrCents).toBe(120000);
      expect(metrics.arr).toBe(1200);

      expect(metrics.activeCustomersCount).toBe(2);
      expect(metrics.activeSubscriptionsCount).toBe(2);

      // ARPU = $100 / 2 = $50 (5000 cents)
      expect(metrics.arpuCents).toBe(5000);
      expect(metrics.arpu).toBe(50);

      // LTV = ARPU / churnRate = 50 / 0.05 = $1000 (100000 cents)
      expect(metrics.ltvCents).toBe(100000);
      expect(metrics.ltv).toBe(1000);
    });
  });

  describe("calculateMrrBreakdown", () => {
    const seatPlan: Plan = {
      id: "plan_seat",
      name: "Pro Per Seat",
      interval: "month",
      intervalCount: 1,
      amount: 50,
      amountCents: 5000,
      currency: "USD",
      pricingModel: "per_seat",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };

    it("computes New, Expansion, Contraction, Churned, and Net New MRR movements", () => {
      const prevSub1: Subscription = {
        id: "sub_1",
        customerId: "cus_1",
        planId: seatPlan.id, // $50/seat
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2026-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      const prevSub2: Subscription = {
        id: "sub_2",
        customerId: "cus_2",
        planId: seatPlan.id,
        status: "active",
        quantity: 2, // $100/mo
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2026-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      const prevSub3: Subscription = {
        id: "sub_3",
        customerId: "cus_3",
        planId: seatPlan.id,
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-01-01T00:00:00Z",
        currentPeriodEnd: "2026-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      };

      // Current month movements:
      // sub_1 expands from 1 to 2 seats ($50 -> $100) -> Expansion: +$50
      const currSub1: Subscription = { ...prevSub1, quantity: 2 };

      // sub_2 contracts from 2 to 1 seat ($100 -> $50) -> Contraction: -$50
      const currSub2: Subscription = { ...prevSub2, quantity: 1 };

      // sub_3 churns (canceled) -> Churned: -$50
      const currSub3: Subscription = { ...prevSub3, status: "canceled" };

      // sub_4 is brand new ($50/mo) -> New: +$50
      const currSub4: Subscription = {
        id: "sub_4",
        customerId: "cus_4",
        planId: seatPlan.id,
        status: "active",
        quantity: 1,
        currentPeriodStart: "2026-02-01T00:00:00Z",
        currentPeriodEnd: "2026-03-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        failedPaymentCount: 0,
        createdAt: "2026-02-01T00:00:00Z",
        updatedAt: "2026-02-01T00:00:00Z",
      };

      const breakdown = calculateMrrBreakdown({
        previousSubscriptions: [prevSub1, prevSub2, prevSub3],
        currentSubscriptions: [currSub1, currSub2, currSub3, currSub4],
        plans: [seatPlan],
      });

      expect(breakdown.newMrrCents).toBe(5000); // $50
      expect(breakdown.expansionMrrCents).toBe(5000); // $50
      expect(breakdown.contractionMrrCents).toBe(5000); // $50
      expect(breakdown.churnedMrrCents).toBe(5000); // $50
      // Net New MRR = 50 + 50 - 50 - 50 = 0
      expect(breakdown.netNewMrrCents).toBe(0);
    });
  });
});
