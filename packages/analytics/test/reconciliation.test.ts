import { describe, expect, it } from "vitest";
import { reconcileSettlement } from "../src/reconciliation.js";
import type { LedgerItem, SettlementItem } from "../src/types.js";

describe("Analytics Settlement Reconciliation Engine", () => {
  it("reports 100% match rate when ledger and settlement align perfectly", () => {
    const ledgerItems: LedgerItem[] = [
      {
        id: "led_1",
        transactionId: "tx_101",
        amount: 50.0,
        amountCents: 5000,
        currency: "USD",
        createdAt: "2026-03-01T10:00:00Z",
      },
      {
        id: "led_2",
        transactionId: "tx_102",
        amount: 25.0,
        amountCents: 2500,
        currency: "USD",
        createdAt: "2026-03-01T11:00:00Z",
      },
    ];

    const settlementItems: SettlementItem[] = [
      {
        id: "stl_1",
        transactionId: "tx_101",
        amount: 50.0,
        amountCents: 5000,
        feeAmountCents: 175, // $1.75 gateway fee
        netAmountCents: 4825,
        currency: "USD",
        settledAt: "2026-03-02T02:00:00Z",
      },
      {
        id: "stl_2",
        transactionId: "tx_102",
        amount: 25.0,
        amountCents: 2500,
        feeAmountCents: 100,
        netAmountCents: 2400,
        currency: "USD",
        settledAt: "2026-03-02T02:00:00Z",
      },
    ];

    const result = reconcileSettlement({ ledgerItems, settlementItems });

    expect(result.matchedCount).toBe(2);
    expect(result.discrepancyCount).toBe(0);
    expect(result.matchRate).toBe(1.0);
    expect(result.totalExpectedCents).toBe(7500);
    expect(result.totalSettledCents).toBe(7500);
    expect(result.totalFeesCents).toBe(275);
    expect(result.netSettledCents).toBe(7225);
    expect(result.differenceCents).toBe(0);
  });

  it("detects missing settlements, unexpected payouts, and amount mismatches", () => {
    const ledgerItems: LedgerItem[] = [
      // 1. Matched
      {
        id: "led_ok",
        transactionId: "tx_ok",
        amount: 100.0,
        amountCents: 10000,
        currency: "USD",
        createdAt: "2026-03-01T10:00:00Z",
      },
      // 2. Missing in settlement
      {
        id: "led_missing",
        transactionId: "tx_missing",
        amount: 80.0,
        amountCents: 8000,
        currency: "USD",
        createdAt: "2026-03-01T11:00:00Z",
      },
      // 3. Amount mismatch
      {
        id: "led_mismatch",
        transactionId: "tx_mismatch",
        amount: 50.0,
        amountCents: 5000,
        currency: "USD",
        createdAt: "2026-03-01T12:00:00Z",
      },
    ];

    const settlementItems: SettlementItem[] = [
      // Matches led_ok
      {
        id: "stl_ok",
        transactionId: "tx_ok",
        amount: 100.0,
        amountCents: 10000,
        currency: "USD",
        settledAt: "2026-03-02T02:00:00Z",
      },
      // Mismatch: settled 4500 instead of 5000
      {
        id: "stl_mismatch",
        transactionId: "tx_mismatch",
        amount: 45.0,
        amountCents: 4500,
        currency: "USD",
        settledAt: "2026-03-02T02:00:00Z",
      },
      // Unexpected settlement (not in ledger)
      {
        id: "stl_extra",
        transactionId: "tx_unrecorded",
        amount: 30.0,
        amountCents: 3000,
        currency: "USD",
        settledAt: "2026-03-02T02:00:00Z",
      },
    ];

    const result = reconcileSettlement({ ledgerItems, settlementItems });

    expect(result.matchedCount).toBe(1);
    expect(result.discrepancyCount).toBe(3);

    const missing = result.discrepancies.find((d) => d.type === "missing_in_settlement");
    expect(missing).toBeDefined();
    expect(missing?.ledgerItem?.id).toBe("led_missing");

    const mismatch = result.discrepancies.find((d) => d.type === "amount_mismatch");
    expect(mismatch).toBeDefined();
    expect(mismatch?.differenceCents).toBe(-500); // 4500 - 5000 = -500

    const unexpected = result.discrepancies.find((d) => d.type === "unexpected_settlement");
    expect(unexpected).toBeDefined();
    expect(unexpected?.settlementItem?.id).toBe("stl_extra");
  });
});
