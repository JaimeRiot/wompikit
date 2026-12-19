import { toCents } from "@wompikit/core";
import type {
  LedgerItem,
  ReconciliationDiscrepancy,
  ReconciliationResult,
  SettlementItem,
} from "./types.js";

export interface ReconcileSettlementOptions {
  ledgerItems: LedgerItem[];
  settlementItems: SettlementItem[];
  toleranceCents?: number | undefined; // Allowed rounding difference, default 0
}

/**
 * Reconciles internal payment records against Wompi daily bank settlements.
 * Solves Gap #7 by detecting missing transactions, payout discrepancies, and unaccounted gateway fees.
 */
export function reconcileSettlement(options: ReconcileSettlementOptions): ReconciliationResult {
  const { ledgerItems, settlementItems, toleranceCents = 0 } = options;

  const discrepancies: ReconciliationDiscrepancy[] = [];
  let matchedCount = 0;

  // Build lookup index for settlement items
  const settlementByTxId = new Map<string, SettlementItem>();
  const settlementByAuthCode = new Map<string, SettlementItem>();
  const settlementByRef = new Map<string, SettlementItem>();
  const matchedSettlementIds = new Set<string>();

  for (const item of settlementItems) {
    if (item.transactionId) settlementByTxId.set(item.transactionId, item);
    if (item.authorizationCode) settlementByAuthCode.set(item.authorizationCode, item);
    if (item.referenceNumber) settlementByRef.set(item.referenceNumber, item);
  }

  let totalExpectedCents = 0;

  // 1. Match each ledger item to a settlement item
  for (const ledger of ledgerItems) {
    const ledgerCents = ledger.amountCents ?? toCents(ledger.amount);
    totalExpectedCents += ledgerCents;

    let matchedSettlement: SettlementItem | undefined;

    if (ledger.transactionId && settlementByTxId.has(ledger.transactionId)) {
      matchedSettlement = settlementByTxId.get(ledger.transactionId);
    } else if (ledger.authorizationCode && settlementByAuthCode.has(ledger.authorizationCode)) {
      matchedSettlement = settlementByAuthCode.get(ledger.authorizationCode);
    } else if (ledger.referenceNumber && settlementByRef.has(ledger.referenceNumber)) {
      matchedSettlement = settlementByRef.get(ledger.referenceNumber);
    }

    if (!matchedSettlement) {
      discrepancies.push({
        type: "missing_in_settlement",
        ledgerItem: ledger,
        differenceCents: ledgerCents,
        reason: `Ledger transaction ${ledger.id} (${ledger.transactionId ?? "no-tx-id"}) was not found in Wompi settlement`,
      });
      continue;
    }

    matchedSettlementIds.add(matchedSettlement.id);

    // Check currency match
    if (ledger.currency.toUpperCase() !== matchedSettlement.currency.toUpperCase()) {
      discrepancies.push({
        type: "currency_mismatch",
        ledgerItem: ledger,
        settlementItem: matchedSettlement,
        differenceCents: 0,
        reason: `Currency mismatch: expected ${ledger.currency}, received ${matchedSettlement.currency}`,
      });
      continue;
    }

    // Check amount match within tolerance
    const settlementGrossCents = matchedSettlement.amountCents ?? toCents(matchedSettlement.amount);
    const amountDiff = Math.abs(settlementGrossCents - ledgerCents);

    if (amountDiff > toleranceCents) {
      discrepancies.push({
        type: "amount_mismatch",
        ledgerItem: ledger,
        settlementItem: matchedSettlement,
        differenceCents: settlementGrossCents - ledgerCents,
        reason: `Amount mismatch: ledger expects ${ledgerCents} cents, settlement reports ${settlementGrossCents} cents (diff: ${settlementGrossCents - ledgerCents} cents)`,
      });
    } else {
      matchedCount += 1;
    }
  }

  // 2. Detect unexpected settlements (payouts without corresponding ledger entries)
  let totalSettledCents = 0;
  let totalFeesCents = 0;
  let netSettledCents = 0;

  for (const settlement of settlementItems) {
    const grossCents = settlement.amountCents ?? toCents(settlement.amount);
    const feeCents = settlement.feeAmountCents ?? 0;
    const netCents = settlement.netAmountCents ?? grossCents - feeCents;

    totalSettledCents += grossCents;
    totalFeesCents += feeCents;
    netSettledCents += netCents;

    if (!matchedSettlementIds.has(settlement.id)) {
      discrepancies.push({
        type: "unexpected_settlement",
        settlementItem: settlement,
        differenceCents: grossCents,
        reason: `Wompi settled ${grossCents} cents for transaction ${settlement.id} (${settlement.transactionId ?? "no-tx-id"}) which is absent from internal ledger`,
      });
    }
  }

  const matchRate =
    ledgerItems.length > 0 ? Number((matchedCount / ledgerItems.length).toFixed(4)) : 1.0;

  const differenceCents = totalSettledCents - totalExpectedCents;

  return {
    matchedCount,
    discrepancyCount: discrepancies.length,
    totalExpectedCents,
    totalSettledCents,
    totalFeesCents,
    netSettledCents,
    differenceCents,
    matchRate,
    discrepancies,
  };
}
