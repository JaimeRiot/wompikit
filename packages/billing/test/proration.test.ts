import { describe, expect, it } from "vitest";
import { calculatePlanPrice, calculateProration } from "../src/proration.js";
import type { Plan } from "../src/types.js";

const mockFlatPlan: Plan = {
  id: "plan_starter",
  name: "Starter Monthly",
  interval: "month",
  intervalCount: 1,
  amount: 30,
  amountCents: 3000,
  currency: "USD",
  pricingModel: "flat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const mockProPlan: Plan = {
  id: "plan_pro",
  name: "Pro Monthly",
  interval: "month",
  intervalCount: 1,
  amount: 60,
  amountCents: 6000,
  currency: "USD",
  pricingModel: "flat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const mockSeatPlan: Plan = {
  id: "plan_team",
  name: "Team Per Seat",
  interval: "month",
  intervalCount: 1,
  amount: 10,
  amountCents: 1000,
  currency: "USD",
  pricingModel: "per_seat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const mockTieredPlan: Plan = {
  id: "plan_tiered",
  name: "Graduated Storage",
  interval: "month",
  intervalCount: 1,
  amount: 0,
  amountCents: 0,
  currency: "USD",
  pricingModel: "tiered",
  tiers: [
    { upTo: 10, unitAmount: 5 }, // 1-10 units @ $5
    { upTo: 50, unitAmount: 3 }, // 11-50 units @ $3
    { upTo: null, unitAmount: 1 }, // 51+ units @ $1
  ],
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("Billing Proration & Plan Pricing Engine", () => {
  describe("calculatePlanPrice", () => {
    it("calculates flat pricing accurately", () => {
      expect(calculatePlanPrice(mockFlatPlan)).toBe(3000);
      expect(calculatePlanPrice(mockProPlan)).toBe(6000);
    });

    it("calculates per-seat pricing multiplying quantity", () => {
      expect(calculatePlanPrice(mockSeatPlan, 1)).toBe(1000);
      expect(calculatePlanPrice(mockSeatPlan, 5)).toBe(5000);
      expect(calculatePlanPrice(mockSeatPlan, 25)).toBe(25000);
    });

    it("calculates graduated tiered pricing across thresholds", () => {
      // 5 units: 5 * $5 = $25 (2500 cents)
      expect(calculatePlanPrice(mockTieredPlan, 5)).toBe(2500);

      // 15 units: 10 * $5 ($50) + 5 * $3 ($15) = $65 (6500 cents)
      expect(calculatePlanPrice(mockTieredPlan, 15)).toBe(6500);

      // 60 units: 10 * $5 ($50) + 40 * $3 ($120) + 10 * $1 ($10) = $180 (18000 cents)
      expect(calculatePlanPrice(mockTieredPlan, 60)).toBe(18000);
    });

    it("throws when quantity is less than 1", () => {
      expect(() => calculatePlanPrice(mockFlatPlan, 0)).toThrowError("Quantity must be at least 1");
    });
  });

  describe("calculateProration", () => {
    const periodStart = "2026-06-01T00:00:00.000Z";
    const periodEnd = "2026-07-01T00:00:00.000Z"; // 30 days = 2,592,000,000 ms

    it("calculates upgrade correctly midway through the cycle (50%)", () => {
      // Midpoint: 15 days in
      const startMs = new Date(periodStart).getTime();
      const endMs = new Date(periodEnd).getTime();
      const changeDate = new Date(startMs + (endMs - startMs) / 2);

      const preview = calculateProration({
        currentPlan: mockFlatPlan, // $30/mo
        newPlan: mockProPlan, // $60/mo
        periodStart,
        periodEnd,
        changeDate,
      });

      // Half of old plan unused = $15 (1500 cents)
      expect(preview.unusedAmountCents).toBe(1500);
      expect(preview.unusedAmount).toBe(15);

      // Half of new plan due = $30 (3000 cents)
      expect(preview.newAmountCents).toBe(3000);
      expect(preview.newAmount).toBe(30);

      // Net amount due = $30 - $15 = $15 (1500 cents)
      expect(preview.netAmountDueCents).toBe(1500);
      expect(preview.netAmountDue).toBe(15);
    });

    it("calculates downgrade resulting in a credit balance (negative netAmountDue)", () => {
      const startMs = new Date(periodStart).getTime();
      const endMs = new Date(periodEnd).getTime();
      const changeDate = new Date(startMs + (endMs - startMs) / 2);

      const preview = calculateProration({
        currentPlan: mockProPlan, // $60/mo
        newPlan: mockFlatPlan, // $30/mo
        periodStart,
        periodEnd,
        changeDate,
      });

      // Unused old plan = $30 (3000 cents)
      expect(preview.unusedAmountCents).toBe(3000);
      // New plan cost for remaining half = $15 (1500 cents)
      expect(preview.newAmountCents).toBe(1500);
      // Net amount due = 1500 - 3000 = -1500 cents (-$15 credit)
      expect(preview.netAmountDueCents).toBe(-1500);
      expect(preview.netAmountDue).toBe(-15);
    });

    it("handles seat quantity increase under per_seat plan", () => {
      const startMs = new Date(periodStart).getTime();
      const endMs = new Date(periodEnd).getTime();
      const changeDate = new Date(startMs + (endMs - startMs) / 2);

      // 5 seats -> 10 seats midway
      const preview = calculateProration({
        currentPlan: mockSeatPlan,
        newPlan: mockSeatPlan,
        currentQuantity: 5,
        newQuantity: 10,
        periodStart,
        periodEnd,
        changeDate,
      });

      // Old: 5 seats * $10 = $50. Unused 50% = $25 (2500 cents)
      expect(preview.unusedAmountCents).toBe(2500);
      // New: 10 seats * $10 = $100. New 50% = $50 (5000 cents)
      expect(preview.newAmountCents).toBe(5000);
      // Net: 5000 - 2500 = $25 (2500 cents)
      expect(preview.netAmountDueCents).toBe(2500);
    });

    it("returns 0 proration if changeDate is equal to or after periodEnd", () => {
      const preview = calculateProration({
        currentPlan: mockFlatPlan,
        newPlan: mockProPlan,
        periodStart,
        periodEnd,
        changeDate: periodEnd,
      });

      expect(preview.unusedAmountCents).toBe(0);
      expect(preview.newAmountCents).toBe(0);
      expect(preview.netAmountDueCents).toBe(0);
    });

    it("throws if periodEnd is before or equal to periodStart", () => {
      expect(() =>
        calculateProration({
          currentPlan: mockFlatPlan,
          newPlan: mockProPlan,
          periodStart: "2026-07-01T00:00:00Z",
          periodEnd: "2026-06-01T00:00:00Z",
        })
      ).toThrowError("periodEnd must be strictly greater than periodStart");
    });
  });
});
