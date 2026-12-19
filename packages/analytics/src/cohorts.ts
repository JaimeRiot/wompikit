import type { Customer, Plan, Subscription } from "@wompikit/billing";
import { calculatePlanMonthlyCents, calculateSubscriptionMonthlyCents } from "./metrics.js";
import type { CohortCell, CohortMatrix, CohortRow } from "./types.js";

export interface BuildCohortMatrixParams {
  customers: Customer[];
  subscriptions: Subscription[];
  plans: Map<string, Plan> | Plan[];
  maxPeriods?: number | undefined; // number of months to analyze (default 12)
}

function getYearMonthKey(dateStr: string | Date): string {
  const d = new Date(dateStr);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function monthDifference(startKey: string, currentKey: string): number {
  const [startYear, startMonth] = startKey.split("-").map(Number) as [number, number];
  const [currYear, currMonth] = currentKey.split("-").map(Number) as [number, number];
  return (currYear - startYear) * 12 + (currMonth - startMonth);
}

/**
 * Builds a cohort retention matrix tracking customer retention rates and retained MRR over time.
 */
export function buildCohortMatrix(params: BuildCohortMatrixParams): CohortMatrix {
  const { customers, subscriptions, plans, maxPeriods = 12 } = params;
  const planMap = plans instanceof Map ? plans : new Map(plans.map((p) => [p.id, p]));

  // 1. Group customers by signup month
  const cohortCustomers = new Map<string, Customer[]>();
  for (const customer of customers) {
    const key = getYearMonthKey(customer.createdAt);
    const list = cohortCustomers.get(key) ?? [];
    list.push(customer);
    cohortCustomers.set(key, list);
  }

  // 2. Group subscriptions by customerId
  const customerSubs = new Map<string, Subscription[]>();
  for (const sub of subscriptions) {
    const list = customerSubs.get(sub.customerId) ?? [];
    list.push(sub);
    customerSubs.set(sub.customerId, list);
  }

  const sortedCohortKeys = Array.from(cohortCustomers.keys()).sort();
  const cohortRows: CohortRow[] = [];

  for (const cohortKey of sortedCohortKeys) {
    const members = cohortCustomers.get(cohortKey) ?? [];
    const initialCount = members.length;
    if (initialCount === 0) continue;

    // Initial MRR (period 0)
    let initialMrrCents = 0;
    for (const member of members) {
      const subs = customerSubs.get(member.id) ?? [];
      for (const sub of subs) {
        const plan = planMap.get(sub.planId);
        if (!plan) continue;

        const terminationDate = sub.endedAt ?? sub.canceledAt;
        if (terminationDate) {
          const termKey = getYearMonthKey(terminationDate);
          if (monthDifference(cohortKey, termKey) < 0) {
            continue;
          }
        }

        const startKey = getYearMonthKey(sub.currentPeriodStart ?? sub.createdAt);
        if (monthDifference(cohortKey, startKey) <= 0) {
          initialMrrCents += calculatePlanMonthlyCents(plan, sub.quantity);
        }
      }
    }

    const periods: CohortCell[] = [];

    for (let periodIndex = 0; periodIndex < maxPeriods; periodIndex++) {
      let retainedCount = 0;
      let retainedMrrCents = 0;

      for (const member of members) {
        const subs = customerSubs.get(member.id) ?? [];
        let memberIsActive = false;
        let memberMrr = 0;

        for (const sub of subs) {
          const plan = planMap.get(sub.planId);
          if (!plan) continue;

          // If subscription started after this period, not active yet
          const startKey = getYearMonthKey(sub.currentPeriodStart ?? sub.createdAt);
          if (monthDifference(cohortKey, startKey) > periodIndex) {
            continue;
          }

          // If subscription ended/canceled in or before this period, skip
          const terminationDate = sub.endedAt ?? sub.canceledAt;
          if (terminationDate) {
            const terminationKey = getYearMonthKey(terminationDate);
            const termDiff = monthDifference(cohortKey, terminationKey);
            if (termDiff <= periodIndex) {
              continue;
            }
          }

          memberIsActive = true;
          memberMrr += calculatePlanMonthlyCents(plan, sub.quantity);
        }

        if (memberIsActive) {
          retainedCount += 1;
          retainedMrrCents += memberMrr;
        }
      }

      // If period is 0 and no subs yet, retained is at least initial count
      const effectiveRetainedCount = periodIndex === 0 ? initialCount : retainedCount;
      const retentionRate =
        initialCount > 0 ? Number((effectiveRetainedCount / initialCount).toFixed(4)) : 0;

      periods.push({
        periodIndex,
        retainedCount: effectiveRetainedCount,
        retentionRate,
        retainedMrrCents: periodIndex === 0 ? initialMrrCents : retainedMrrCents,
      });
    }

    cohortRows.push({
      cohortMonth: cohortKey,
      initialCustomersCount: initialCount,
      initialMrrCents,
      periods,
    });
  }

  // Calculate average retention by period
  const averageRetentionByPeriod: Array<{ periodIndex: number; averageRate: number }> = [];
  for (let periodIndex = 0; periodIndex < maxPeriods; periodIndex++) {
    const validCells = cohortRows
      .map((r) => r.periods[periodIndex])
      .filter((c): c is CohortCell => c !== undefined);

    if (validCells.length > 0) {
      const sumRates = validCells.reduce((acc, c) => acc + c.retentionRate, 0);
      averageRetentionByPeriod.push({
        periodIndex,
        averageRate: Number((sumRates / validCells.length).toFixed(4)),
      });
    }
  }

  return {
    cohorts: cohortRows,
    averageRetentionByPeriod,
  };
}
