import type { Customer, Plan, Subscription } from "@wompikit/billing";
import { describe, expect, it } from "vitest";
import { buildCohortMatrix } from "../src/cohorts.js";

const plan: Plan = {
  id: "plan_saas",
  name: "SaaS Plan",
  interval: "month",
  intervalCount: 1,
  amount: 100,
  amountCents: 10000,
  currency: "USD",
  pricingModel: "flat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("Analytics Cohort Retention Matrix", () => {
  it("builds monthly cohort matrix and tracks customer drop-off over periods", () => {
    // 2 customers signed up in Jan 2026
    const cus1: Customer = {
      id: "cus_jan_1",
      email: "jan1@test.com",
      name: "Jan One",
      createdAt: "2026-01-15T00:00:00Z",
      updatedAt: "2026-01-15T00:00:00Z",
    };
    const cus2: Customer = {
      id: "cus_jan_2",
      email: "jan2@test.com",
      name: "Jan Two",
      createdAt: "2026-01-20T00:00:00Z",
      updatedAt: "2026-01-20T00:00:00Z",
    };

    // Subscriptions:
    // cus1 stays active
    const sub1: Subscription = {
      id: "sub_1",
      customerId: cus1.id,
      planId: plan.id,
      status: "active",
      quantity: 1,
      currentPeriodStart: "2026-01-15T00:00:00Z",
      currentPeriodEnd: "2026-02-15T00:00:00Z",
      cancelAtPeriodEnd: false,
      failedPaymentCount: 0,
      createdAt: "2026-01-15T00:00:00Z",
      updatedAt: "2026-01-15T00:00:00Z",
    };

    // cus2 cancels in February (Month 1 drop-off)
    const sub2: Subscription = {
      id: "sub_2",
      customerId: cus2.id,
      planId: plan.id,
      status: "canceled",
      quantity: 1,
      currentPeriodStart: "2026-01-20T00:00:00Z",
      currentPeriodEnd: "2026-02-20T00:00:00Z",
      cancelAtPeriodEnd: false,
      canceledAt: "2026-02-01T00:00:00Z",
      endedAt: "2026-02-01T00:00:00Z",
      failedPaymentCount: 0,
      createdAt: "2026-01-20T00:00:00Z",
      updatedAt: "2026-02-01T00:00:00Z",
    };

    const matrix = buildCohortMatrix({
      customers: [cus1, cus2],
      subscriptions: [sub1, sub2],
      plans: [plan],
      maxPeriods: 3,
    });

    expect(matrix.cohorts).toHaveLength(1);
    const janCohort = matrix.cohorts[0];
    expect(janCohort?.cohortMonth).toBe("2026-01");
    expect(janCohort?.initialCustomersCount).toBe(2);
    expect(janCohort?.initialMrrCents).toBe(20000); // 2 * $100

    // Period 0: 100% retention
    expect(janCohort?.periods[0]?.retentionRate).toBe(1.0);
    expect(janCohort?.periods[0]?.retainedCount).toBe(2);

    // Period 1 (Month 1): sub2 dropped off -> 1 retained = 50%
    expect(janCohort?.periods[1]?.retentionRate).toBe(0.5);
    expect(janCohort?.periods[1]?.retainedCount).toBe(1);
    expect(janCohort?.periods[1]?.retainedMrrCents).toBe(10000);

    // Average retention
    expect(matrix.averageRetentionByPeriod).toHaveLength(3);
    expect(matrix.averageRetentionByPeriod[0]?.averageRate).toBe(1.0);
    expect(matrix.averageRetentionByPeriod[1]?.averageRate).toBe(0.5);
  });
});
