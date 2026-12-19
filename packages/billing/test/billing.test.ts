import { createWompiClient } from "@wompikit/core";
import { describe, expect, it, vi } from "vitest";
import { MemoryAdapter } from "../src/adapters/memory.js";
import {
  BILLING_CHARGE_UNSUPPORTED,
  BillingChargeUnsupportedError,
  type BillingEngine,
  type ChargeResult,
  createBilling,
} from "../src/billing.js";
import type { Customer } from "../src/types.js";

describe("BillingEngine Full Lifecycle Integration", () => {
  it("orchestrates customer creation, subscription with trial, and upgrade with proration", async () => {
    const storage = new MemoryAdapter();
    const billing = createBilling({ storage, portalSecret: "test-secret" });

    // 1. Create Plans
    const starterPlan = await billing.createPlan({
      name: "Starter Monthly",
      interval: "month",
      amount: 20.0,
      trialDays: 14,
    });

    const proPlan = await billing.createPlan({
      name: "Pro Monthly",
      interval: "month",
      amount: 50.0,
    });

    expect(starterPlan.id).toBeDefined();
    expect(proPlan.id).toBeDefined();

    // 2. Create Customer
    const customer = await billing.createCustomer({
      email: "founder@startup.sv",
      name: "Nayib Founder",
    });

    expect(customer.id).toBeDefined();

    // 3. Create Subscription with 14-day trial
    const { subscription: trialSub, invoice: trialInvoice } = await billing.createSubscription({
      customerId: customer.id,
      planId: starterPlan.id,
    });

    expect(trialSub.status).toBe("trialing");
    expect(trialSub.trialEnd).toBeDefined();
    expect(trialInvoice).toBeUndefined(); // No upfront charge for trial

    // 4. Create Active Subscription (no trial)
    const activeCustomer = await billing.createCustomer({
      email: "coo@acme.com",
      name: "Acme COO",
    });

    const { subscription: activeSub, invoice: initialInvoice } = await billing.createSubscription({
      customerId: activeCustomer.id,
      planId: starterPlan.id,
      trialDays: 0,
    });

    expect(activeSub.status).toBe("active");
    expect(initialInvoice).toBeDefined();
    expect(initialInvoice?.amountCents).toBe(2000);
    expect(initialInvoice?.correlativeNumber).toBe("INV-2026-00001");

    // 5. Preview Upgrade
    const preview = await billing.previewSubscriptionUpdate(activeSub.id, {
      newPlanId: proPlan.id,
    });

    expect(preview.newAmountCents).toBeGreaterThan(0);
    expect(preview.unusedAmountCents).toBeGreaterThan(0);

    // 6. Execute Upgrade with Proration
    const { subscription: upgradedSub, invoice: prorationInvoice } =
      await billing.updateSubscription(activeSub.id, {
        newPlanId: proPlan.id,
        prorate: true,
      });

    expect(upgradedSub.planId).toBe(proPlan.id);
    expect(prorationInvoice).toBeDefined();
    expect(prorationInvoice?.status).toBe("open");
    expect(prorationInvoice?.correlativeNumber).toBe("INV-2026-00002");

    // 7. Cancel Subscription at Period End
    const cancelAtPeriodEnd = await billing.cancelSubscription(upgradedSub.id, {
      atPeriodEnd: true,
    });
    expect(cancelAtPeriodEnd.cancelAtPeriodEnd).toBe(true);
    expect(cancelAtPeriodEnd.status).toBe("active");

    // 8. Reactivate Subscription
    const reactivated = await billing.reactivateSubscription(cancelAtPeriodEnd.id);
    expect(reactivated.cancelAtPeriodEnd).toBe(false);

    // 9. Immediate Cancellation
    const immediateCancel = await billing.cancelSubscription(reactivated.id, {
      atPeriodEnd: false,
    });
    expect(immediateCancel.status).toBe("canceled");
    expect(immediateCancel.canceledAt).toBeDefined();

    // 10. Portal Session Generation & Verification
    const portalSession = billing.createPortalSession(customer.id, "https://startup.sv/account");
    expect(portalSession.url).toContain("startup.sv");
    const verified = billing.verifyPortalSession(portalSession.token);
    expect(verified.valid).toBe(true);
  });

  it("handles payment renewals and dunning retries on card failures", async () => {
    const storage = new MemoryAdapter();
    const onFailed = vi.fn();
    const billing = createBilling({
      storage,
      dunning: {
        retries: [0, 3, 5, 7],
        onFailedPayment: onFailed,
      },
    });

    const plan = await billing.createPlan({
      name: "SaaS Basic",
      interval: "month",
      amount: 15.0,
    });

    const customer = await billing.createCustomer({
      email: "user@dunning.test",
      name: "Dunning User",
    });

    const { subscription } = await billing.createSubscription({
      customerId: customer.id,
      planId: plan.id,
      trialDays: 0,
    });

    // Renewals only run once the current period has ended, so the period is
    // moved into the past before the retry (regression: processRenewal used to
    // charge a period that was still running).
    await storage.saveSubscription({
      ...subscription,
      currentPeriodStart: new Date(Date.now() - 60 * 86400000).toISOString(),
      currentPeriodEnd: new Date(Date.now() - 86400000).toISOString(),
    });

    // Simulate renewal without payment token (fails charge)
    const renewalResult = await billing.processRenewal(subscription.id);
    expect(renewalResult.success).toBe(false);
    expect(renewalResult.subscription.status).toBe("past_due");
    expect(renewalResult.subscription.failedPaymentCount).toBe(1);
    expect(renewalResult.subscription.nextRetryAt).toBeDefined();
    expect(onFailed).toHaveBeenCalledWith(expect.any(Object), 1);
  });

  it("fails fast with a typed error and no API request when charging a stored token", async () => {
    const storage = new MemoryAdapter();
    const mockFetch = vi.fn();
    const wompi = createWompiClient({
      clientId: "client_test",
      clientSecret: "secret_test",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const billing = createBilling({ storage, wompi, appId: "app_1" });

    const customer = await billing.createCustomer({
      email: "token@customer.sv",
      name: "Token Customer",
      defaultTokenId: "tok_123",
    });

    // executeCharge is private: exercise it through a typed test seam.
    const engine = billing as unknown as {
      executeCharge: (c: Customer, amount: number, description: string) => Promise<ChargeResult>;
    };
    const result = await engine.executeCharge(customer, 10, "Plan Pro");

    expect(result.success).toBe(false);
    expect(result.transactionId).toBeUndefined();
    expect(result.error).toBeInstanceOf(BillingChargeUnsupportedError);
    expect(result.error?.code).toBe(BILLING_CHARGE_UNSUPPORTED);
    expect(result.error?.message).toContain("not supported by Wompi SV");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("keeps the subscription contract intact when only a stored token is available", async () => {
    const storage = new MemoryAdapter();
    const mockFetch = vi.fn();
    const wompi = createWompiClient({
      clientId: "client_test",
      clientSecret: "secret_test",
      fetch: mockFetch as unknown as typeof fetch,
    });
    const billing = createBilling({ storage, wompi, appId: "app_1" });

    const plan = await billing.createPlan({
      name: "Token Plan",
      interval: "month",
      amount: 25.0,
    });
    const customer = await billing.createCustomer({
      email: "subscriber@customer.sv",
      name: "Token Subscriber",
      defaultTokenId: "tok_456",
    });

    const { subscription, invoice } = await billing.createSubscription({
      customerId: customer.id,
      planId: plan.id,
      trialDays: 0,
    });

    expect(subscription.status).toBe("active");
    expect(invoice?.status).toBe("open");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("Renewal guards (idempotency and billable state)", () => {
  /** Creates a subscription whose current period already ended. */
  async function createEndedSubscription(
    billing: BillingEngine,
    storage: MemoryAdapter,
    email: string
  ) {
    const plan = await billing.createPlan({
      name: `Plan ${email}`,
      interval: "month",
      amount: 30.0,
    });
    const customer = await billing.createCustomer({ email, name: "Renewal Guard" });
    const { subscription } = await billing.createSubscription({
      customerId: customer.id,
      planId: plan.id,
      trialDays: 0,
    });

    const ended = {
      ...subscription,
      currentPeriodStart: new Date(Date.now() - 60 * 86400000).toISOString(),
      currentPeriodEnd: new Date(Date.now() - 86400000).toISOString(),
    };
    await storage.saveSubscription(ended);

    return { plan, customer, subscription: ended };
  }

  it("skips a renewal while the current period is still running", async () => {
    const storage = new MemoryAdapter();
    const chargeCustomer = vi.fn().mockResolvedValue({ success: true, transactionId: "tx_early" });
    const billing = createBilling({ storage, chargeCustomer });

    const plan = await billing.createPlan({ name: "Running", interval: "month", amount: 10 });
    const customer = await billing.createCustomer({ email: "running@acme.sv", name: "Running" });
    const { subscription } = await billing.createSubscription({
      customerId: customer.id,
      planId: plan.id,
      trialDays: 0,
    });

    // The initial invoice is charged on creation; only the renewal matters here.
    chargeCustomer.mockClear();

    const result = await billing.processRenewal(subscription.id);

    expect(result.success).toBe(false);
    expect(result.subscription.status).toBe("active");
    expect(result.invoice.status).toBe("void");
    expect(chargeCustomer).not.toHaveBeenCalled();
  });

  it("never charges a canceled subscription nor revives it", async () => {
    const storage = new MemoryAdapter();
    const chargeCustomer = vi
      .fn()
      .mockResolvedValue({ success: true, transactionId: "tx_canceled" });
    const billing = createBilling({ storage, chargeCustomer });

    const { subscription } = await createEndedSubscription(billing, storage, "canceled@acme.sv");
    const canceled = await billing.cancelSubscription(subscription.id, { atPeriodEnd: false });
    chargeCustomer.mockClear();

    const result = await billing.processRenewal(canceled.id);

    expect(result.success).toBe(false);
    expect(result.subscription.status).toBe("canceled");
    expect(result.invoice.status).toBe("void");
    expect(chargeCustomer).not.toHaveBeenCalled();
  });

  it("charges the renewal once when the same period is processed twice", async () => {
    const storage = new MemoryAdapter();
    const chargeCustomer = vi.fn().mockResolvedValue({ success: true, transactionId: "tx_once" });
    const billing = createBilling({ storage, chargeCustomer });

    const { subscription } = await createEndedSubscription(billing, storage, "once@acme.sv");
    chargeCustomer.mockClear();

    const first = await billing.processRenewal(subscription.id);
    expect(first.success).toBe(true);
    expect(first.invoice.status).toBe("paid");

    // The subscription now covers the new period, so a repeat call is a no-op.
    const repeated = await billing.processRenewal(subscription.id);
    expect(repeated.success).toBe(false);
    expect(chargeCustomer).toHaveBeenCalledTimes(1);

    // Simulates a retry that still sees the old, already-charged period (stale
    // read / duplicated job): the paid invoice for that period is returned
    // instead of charging the customer a second time.
    await storage.saveSubscription(subscription);
    const retried = await billing.processRenewal(subscription.id);

    expect(chargeCustomer).toHaveBeenCalledTimes(1);
    expect(retried.success).toBe(true);
    expect(retried.invoice.id).toBe(first.invoice.id);
  });

  it("shares a single charge between concurrent renewals of the same subscription", async () => {
    const storage = new MemoryAdapter();
    const chargeCustomer = vi.fn().mockResolvedValue({ success: true, transactionId: "tx_race" });
    const billing = createBilling({ storage, chargeCustomer });

    const { subscription } = await createEndedSubscription(billing, storage, "race@acme.sv");
    chargeCustomer.mockClear();

    const [first, second] = await Promise.all([
      billing.processRenewal(subscription.id),
      billing.processRenewal(subscription.id),
    ]);

    expect(chargeCustomer).toHaveBeenCalledTimes(1);
    expect(first.invoice.id).toBe(second.invoice.id);
  });

  it("rejects a second live subscription for the same customer", async () => {
    const storage = new MemoryAdapter();
    const billing = createBilling({ storage });

    const plan = await billing.createPlan({ name: "Single", interval: "month", amount: 10 });
    const customer = await billing.createCustomer({ email: "single@acme.sv", name: "Single" });

    await billing.createSubscription({ customerId: customer.id, planId: plan.id, trialDays: 0 });

    await expect(
      billing.createSubscription({ customerId: customer.id, planId: plan.id, trialDays: 0 })
    ).rejects.toThrow(/already has a live subscription/);

    // A canceled subscription no longer blocks a new one.
    const subscriptions = await storage.listSubscriptionsByCustomer(customer.id);
    await billing.cancelSubscription(subscriptions[0]?.id as string, { atPeriodEnd: false });

    const { subscription: replacement } = await billing.createSubscription({
      customerId: customer.id,
      planId: plan.id,
      trialDays: 0,
    });
    expect(replacement.status).toBe("active");
  });
});
