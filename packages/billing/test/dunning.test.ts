import { describe, expect, it } from "vitest";
import {
  DEFAULT_DUNNING_RETRIES,
  calculateNextRetry,
  handleFailedPayment,
  handleSuccessfulPayment,
} from "../src/dunning.js";
import type { Subscription } from "../src/types.js";

const mockSubscription: Subscription = {
  id: "sub_test_123",
  customerId: "cus_test_456",
  planId: "plan_pro",
  status: "active",
  quantity: 1,
  currentPeriodStart: "2026-06-01T00:00:00.000Z",
  currentPeriodEnd: "2026-07-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  failedPaymentCount: 0,
  createdAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
};

describe("Billing Dunning Engine", () => {
  describe("calculateNextRetry", () => {
    it("returns correct scheduled dates for standard [0, 3, 5, 7] retries", () => {
      const baseDate = new Date("2026-06-01T12:00:00.000Z");

      // Attempt 1 (index 1 -> 3 days from base)
      const retry1 = calculateNextRetry(1, baseDate, DEFAULT_DUNNING_RETRIES);
      expect(retry1).not.toBeNull();
      expect(retry1?.toISOString()).toBe("2026-06-04T12:00:00.000Z");

      // Attempt 2 (index 2 -> 5 days from base)
      const retry2 = calculateNextRetry(2, baseDate, DEFAULT_DUNNING_RETRIES);
      expect(retry2?.toISOString()).toBe("2026-06-06T12:00:00.000Z");

      // Attempt 3 (index 3 -> 7 days from base)
      const retry3 = calculateNextRetry(3, baseDate, DEFAULT_DUNNING_RETRIES);
      expect(retry3?.toISOString()).toBe("2026-06-08T12:00:00.000Z");

      // Attempt 4 (index 4 -> exhausted)
      const retry4 = calculateNextRetry(4, baseDate, DEFAULT_DUNNING_RETRIES);
      expect(retry4).toBeNull();
    });
  });

  describe("handleFailedPayment", () => {
    it("transitions active subscription to past_due on first payment failure", () => {
      const now = new Date("2026-07-01T00:00:00.000Z");
      const result = handleFailedPayment(mockSubscription, { retries: [0, 3, 5, 7] }, now);

      expect(result.isTerminalFailure).toBe(false);
      expect(result.updatedSubscription.status).toBe("past_due");
      expect(result.updatedSubscription.failedPaymentCount).toBe(1);
      expect(result.updatedSubscription.nextRetryAt).toBe("2026-07-04T00:00:00.000Z");
    });

    it("transitions to canceled when all dunning retries are exhausted", () => {
      const now = new Date("2026-07-15T00:00:00.000Z");
      const pastDueSub: Subscription = {
        ...mockSubscription,
        status: "past_due",
        failedPaymentCount: 3, // next failure will be count 4 (exhausted)
      };

      const result = handleFailedPayment(pastDueSub, { retries: [0, 3, 5, 7] }, now);

      expect(result.isTerminalFailure).toBe(true);
      expect(result.updatedSubscription.status).toBe("canceled");
      expect(result.updatedSubscription.failedPaymentCount).toBe(4);
      expect(result.updatedSubscription.nextRetryAt).toBeUndefined();
      expect(result.updatedSubscription.canceledAt).toBe(now.toISOString());
    });
  });

  describe("handleSuccessfulPayment", () => {
    it("resets failedPaymentCount and activates subscription on successful recovery", () => {
      const pastDueSub: Subscription = {
        ...mockSubscription,
        status: "past_due",
        failedPaymentCount: 2,
        nextRetryAt: "2026-07-10T00:00:00.000Z",
      };

      const newStart = new Date("2026-07-01T00:00:00.000Z");
      const newEnd = new Date("2026-08-01T00:00:00.000Z");
      const recovered = handleSuccessfulPayment(pastDueSub, newStart, newEnd);

      expect(recovered.status).toBe("active");
      expect(recovered.failedPaymentCount).toBe(0);
      expect(recovered.nextRetryAt).toBeUndefined();
      expect(recovered.currentPeriodStart).toBe(newStart.toISOString());
      expect(recovered.currentPeriodEnd).toBe(newEnd.toISOString());
    });

    it("does not revive a canceled subscription when a payment lands", () => {
      const canceledSub: Subscription = {
        ...mockSubscription,
        status: "canceled",
        canceledAt: "2026-06-15T00:00:00.000Z",
        endedAt: "2026-06-15T00:00:00.000Z",
      };

      const newStart = new Date("2026-07-01T00:00:00.000Z");
      const newEnd = new Date("2026-08-01T00:00:00.000Z");
      const result = handleSuccessfulPayment(canceledSub, newStart, newEnd);

      expect(result.status).toBe("canceled");
      expect(result.endedAt).toBe(canceledSub.endedAt);
      expect(result.currentPeriodEnd).toBe(canceledSub.currentPeriodEnd);
    });
  });
});
