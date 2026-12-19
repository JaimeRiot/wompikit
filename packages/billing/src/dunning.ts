import type { DunningConfig, Subscription } from "./types.js";

export const DEFAULT_DUNNING_RETRIES = [0, 3, 5, 7];

/**
 * Calculates the next retry timestamp based on the number of failed attempts
 * and the configured schedule of retry intervals (in days).
 *
 * @param failedPaymentCount Number of failures so far (1-indexed after a failure).
 * @param fromDate Reference date to add the interval from (defaults to now).
 * @param schedule Retry intervals in days. Default is [0, 3, 5, 7].
 * @returns Date of next retry, or null if all scheduled attempts have been exhausted.
 */
export function calculateNextRetry(
  failedPaymentCount: number,
  fromDate = new Date(),
  schedule: number[] = DEFAULT_DUNNING_RETRIES
): Date | null {
  if (failedPaymentCount >= schedule.length) {
    return null;
  }

  const daysUntilNext = schedule[failedPaymentCount] ?? 0;
  const nextDate = new Date(fromDate);
  nextDate.setDate(nextDate.getDate() + daysUntilNext);
  return nextDate;
}

export interface DunningTransitionResult {
  updatedSubscription: Subscription;
  isTerminalFailure: boolean;
  nextRetryDate: Date | null;
}

/**
 * Applies dunning state transitions to a subscription when a payment charge fails.
 */
export function handleFailedPayment(
  subscription: Subscription,
  config?: Partial<DunningConfig> | undefined,
  now = new Date()
): DunningTransitionResult {
  const schedule = config?.retries ?? DEFAULT_DUNNING_RETRIES;
  const newFailedCount = subscription.failedPaymentCount + 1;
  const nextRetry = calculateNextRetry(newFailedCount, now, schedule);

  const isTerminalFailure = nextRetry === null;

  const updatedSubscription: Subscription = {
    ...subscription,
    failedPaymentCount: newFailedCount,
    status: isTerminalFailure ? "canceled" : "past_due",
    nextRetryAt: nextRetry ? nextRetry.toISOString() : undefined,
    canceledAt: isTerminalFailure ? now.toISOString() : subscription.canceledAt,
    updatedAt: now.toISOString(),
  };

  return {
    updatedSubscription,
    isTerminalFailure,
    nextRetryDate: nextRetry,
  };
}

/**
 * Resets dunning counters and sets subscription back to active after a successful payment.
 *
 * A `canceled` subscription is never revived: the engine must not bill it, so
 * a payment landing on one is a duplicate/late notification that has to be
 * reconciled by a human instead of silently reactivating the subscription.
 */
export function handleSuccessfulPayment(
  subscription: Subscription,
  newPeriodStart: Date,
  newPeriodEnd: Date,
  now = new Date()
): Subscription {
  if (subscription.status === "canceled") {
    return { ...subscription, updatedAt: now.toISOString() };
  }

  return {
    ...subscription,
    status: "active",
    failedPaymentCount: 0,
    nextRetryAt: undefined,
    currentPeriodStart: newPeriodStart.toISOString(),
    currentPeriodEnd: newPeriodEnd.toISOString(),
    updatedAt: now.toISOString(),
  };
}
