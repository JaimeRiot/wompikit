/**
 * @wompikit/analytics - Canonical TypeScript Types
 */

export interface RevenueMetrics {
  mrr: number;
  mrrCents: number;
  arr: number;
  arrCents: number;
  activeSubscriptionsCount: number;
  activeCustomersCount: number;
  arpu: number;
  arpuCents: number;
  userChurnRate: number;
  revenueChurnRate: number;
  ltv: number;
  ltvCents: number;
  currency: string;
}

export interface MrrBreakdown {
  newMrr: number;
  newMrrCents: number;
  expansionMrr: number;
  expansionMrrCents: number;
  contractionMrr: number;
  contractionMrrCents: number;
  churnedMrr: number;
  churnedMrrCents: number;
  netNewMrr: number;
  netNewMrrCents: number;
}

export interface CohortCell {
  periodIndex: number;
  retainedCount: number;
  retentionRate: number;
  retainedMrrCents: number;
}

export interface CohortRow {
  cohortMonth: string; // e.g. "2026-01"
  initialCustomersCount: number;
  initialMrrCents: number;
  periods: CohortCell[];
}

export interface CohortMatrix {
  cohorts: CohortRow[];
  averageRetentionByPeriod: Array<{
    periodIndex: number;
    averageRate: number;
  }>;
}

export interface SettlementItem {
  id: string;
  transactionId?: string | undefined;
  authorizationCode?: string | undefined;
  referenceNumber?: string | undefined;
  amount: number;
  amountCents: number;
  feeAmountCents?: number | undefined;
  netAmountCents?: number | undefined;
  currency: string;
  settledAt: string;
}

export interface LedgerItem {
  id: string;
  transactionId?: string | undefined;
  authorizationCode?: string | undefined;
  referenceNumber?: string | undefined;
  amount: number;
  amountCents: number;
  currency: string;
  createdAt: string;
}

export type DiscrepancyType =
  | "amount_mismatch"
  | "missing_in_settlement"
  | "unexpected_settlement"
  | "currency_mismatch";

export interface ReconciliationDiscrepancy {
  type: DiscrepancyType;
  ledgerItem?: LedgerItem | undefined;
  settlementItem?: SettlementItem | undefined;
  differenceCents: number;
  reason: string;
}

export interface ReconciliationResult {
  matchedCount: number;
  discrepancyCount: number;
  totalExpectedCents: number;
  totalSettledCents: number;
  totalFeesCents: number;
  netSettledCents: number;
  differenceCents: number;
  matchRate: number;
  discrepancies: ReconciliationDiscrepancy[];
}
