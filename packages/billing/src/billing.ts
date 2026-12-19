import type { WompiClient } from "@wompikit/core";
import { toCents, toDecimal } from "@wompikit/core";
import { nanoid } from "nanoid";
import { handleFailedPayment, handleSuccessfulPayment } from "./dunning.js";
import { createInvoice, markInvoiceAsPaid } from "./invoices.js";
import { createPortalSession, type PortalSession, verifyPortalSession } from "./portal.js";
import { calculatePlanPrice, calculateProration } from "./proration.js";
import type {
  CreateCustomerInput,
  CreatePlanInput,
  CreateSubscriptionInput,
  Customer,
  DunningConfig,
  Invoice,
  Plan,
  PlanInterval,
  ProrationPreview,
  StorageAdapter,
  Subscription,
  SubscriptionStatus,
  UpdateSubscriptionInput,
} from "./types.js";

export interface BillingConfig {
  storage: StorageAdapter;
  wompi?: WompiClient | undefined;
  appId?: string | undefined;
  dunning?: Partial<DunningConfig> | undefined;
  portalSecret?: string | undefined;
  portalBaseUrl?: string | undefined;
  chargeCustomer?:
    | ((
        customer: Customer,
        amount: number,
        description: string
      ) => Promise<{ success: boolean; transactionId?: string | undefined }>)
    | undefined;
}

/**
 * Error code returned when a charge requires an unattended token payment.
 */
export const BILLING_CHARGE_UNSUPPORTED = "BILLING_CHARGE_UNSUPPORTED" as const;

/**
 * Returned (never thrown) when billing cannot charge a stored token because
 * Wompi SV exposes no unattended token charge endpoint.
 *
 * Alternatives:
 * - `EnlacePagoRecurrente`: manual affiliation, the customer authorizes the recurring charge.
 * - `TokenizadaSin3Ds`: charges a tokenized card, but requires a CVV per charge.
 *
 * Billing redesign is pending (P3).
 */
export class BillingChargeUnsupportedError extends Error {
  readonly code = BILLING_CHARGE_UNSUPPORTED;

  constructor(
    message = "Unattended charges with a stored token are not supported by Wompi SV. " +
      "Use EnlacePagoRecurrente (manual affiliation) or TokenizadaSin3Ds (requires a CVV per charge). " +
      "Billing redesign pending (P3)."
  ) {
    super(message);
    this.name = "BillingChargeUnsupportedError";
  }
}

export interface ChargeResult {
  success: boolean;
  transactionId?: string | undefined;
  error?: BillingChargeUnsupportedError | undefined;
}

export function addInterval(date: Date, interval: PlanInterval, count = 1): Date {
  const result = new Date(date);
  switch (interval) {
    case "day":
      result.setDate(result.getDate() + count);
      break;
    case "week":
      result.setDate(result.getDate() + count * 7);
      break;
    case "month":
      result.setMonth(result.getMonth() + count);
      break;
    case "year":
      result.setFullYear(result.getFullYear() + count);
      break;
  }
  return result;
}

/**
 * Statuses in which a subscription is still live, so a customer cannot start a
 * second one (that would bill the same period twice).
 */
const LIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = ["active", "trialing", "past_due"];

/**
 * Statuses a renewal is allowed to charge. `canceled` and `unpaid`
 * subscriptions are never billed again.
 */
const CHARGEABLE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = ["active", "past_due"];

export class BillingEngine {
  private storage: StorageAdapter;
  private wompi?: WompiClient | undefined;
  private appId?: string | undefined;
  private dunning?: Partial<DunningConfig> | undefined;
  private portalSecret?: string | undefined;
  private portalBaseUrl?: string | undefined;
  private chargeCustomer?: BillingConfig["chargeCustomer"];
  /** Renewals currently running, keyed by subscription id (see processRenewal). */
  private renewalsInFlight = new Map<
    string,
    Promise<{ success: boolean; subscription: Subscription; invoice: Invoice }>
  >();

  constructor(config: BillingConfig) {
    this.storage = config.storage;
    this.wompi = config.wompi;
    this.appId = config.appId;
    this.dunning = config.dunning;
    // No default secret: a well-known fallback would let anyone forge portal
    // session tokens. The error surfaces when a portal session is actually
    // created/verified so non-portal consumers are unaffected.
    this.portalSecret = config.portalSecret;
    this.portalBaseUrl = config.portalBaseUrl;
    this.chargeCustomer = config.chargeCustomer;
  }

  private requirePortalSecret(): string {
    if (!this.portalSecret) {
      throw new Error(
        "A portalSecret is required to sign or verify customer portal sessions. " +
          "Configure PORTAL_SECRET (at least 32 characters) instead of relying on a default."
      );
    }
    return this.portalSecret;
  }

  private async executeCharge(
    customer: Customer,
    amount: number,
    description: string
  ): Promise<ChargeResult> {
    if (this.chargeCustomer) {
      return this.chargeCustomer(customer, amount, description);
    }

    if (this.wompi && this.appId && customer.defaultTokenId) {
      // Wompi SV has no unattended token charge endpoint: Quick-pay only generates a
      // QR that the customer must scan, so it cannot charge a stored token. Fail fast
      // with a typed error instead of issuing a semantically wrong API call.
      return { success: false, error: new BillingChargeUnsupportedError() };
    }

    return { success: false };
  }

  // --- Plans ---
  async createPlan(input: CreatePlanInput): Promise<Plan> {
    const now = new Date().toISOString();
    const amountCents = toCents(input.amount);
    const plan: Plan = {
      id: input.id ?? `plan_${nanoid(12)}`,
      name: input.name,
      interval: input.interval,
      intervalCount: input.intervalCount ?? 1,
      amount: input.amount,
      amountCents,
      currency: input.currency ?? "USD",
      pricingModel: input.pricingModel ?? "flat",
      trialDays: input.trialDays,
      tiers: input.tiers,
      description: input.description,
      metadata: input.metadata,
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.savePlan(plan);
    return plan;
  }

  async getPlan(id: string): Promise<Plan | null> {
    return this.storage.getPlan(id);
  }

  async listPlans(): Promise<Plan[]> {
    return this.storage.listPlans();
  }

  // --- Customers ---
  async createCustomer(input: CreateCustomerInput): Promise<Customer> {
    const existing = await this.storage.getCustomerByEmail(input.email);
    if (existing) {
      throw new Error(`Customer with email "${input.email}" already exists`);
    }

    const now = new Date().toISOString();
    const customer: Customer = {
      id: input.id ?? `cus_${nanoid(16)}`,
      email: input.email.toLowerCase().trim(),
      name: input.name,
      phone: input.phone,
      defaultTokenId: input.defaultTokenId,
      metadata: input.metadata,
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.saveCustomer(customer);
    return customer;
  }

  async getCustomer(id: string): Promise<Customer | null> {
    return this.storage.getCustomer(id);
  }

  async getCustomerByEmail(email: string): Promise<Customer | null> {
    return this.storage.getCustomerByEmail(email);
  }

  async updateCustomerToken(customerId: string, defaultTokenId: string): Promise<Customer> {
    const customer = await this.storage.getCustomer(customerId);
    if (!customer) {
      throw new Error(`Customer ${customerId} not found`);
    }

    const updated: Customer = {
      ...customer,
      defaultTokenId,
      updatedAt: new Date().toISOString(),
    };

    await this.storage.saveCustomer(updated);
    return updated;
  }

  // --- Subscriptions ---
  async createSubscription(input: CreateSubscriptionInput): Promise<{
    subscription: Subscription;
    invoice?: Invoice | undefined;
  }> {
    const customer = await this.storage.getCustomer(input.customerId);
    if (!customer) {
      throw new Error(`Customer ${input.customerId} not found`);
    }

    const plan = await this.storage.getPlan(input.planId);
    if (!plan) {
      throw new Error(`Plan ${input.planId} not found`);
    }

    // A customer may only hold one live subscription: a second one would be
    // billed in parallel for the same plan period. Plan changes go through
    // updateSubscription(), which prorates the running subscription.
    const liveSubscription = (await this.storage.listSubscriptionsByCustomer(customer.id)).find(
      (sub) => LIVE_SUBSCRIPTION_STATUSES.includes(sub.status)
    );
    if (liveSubscription) {
      throw new Error(
        `Customer ${customer.id} already has a live subscription (${liveSubscription.id}, status "${liveSubscription.status}")`
      );
    }

    const now = input.startDate ?? new Date();
    const quantity = input.quantity ?? 1;
    const trialDays = input.trialDays ?? plan.trialDays ?? 0;

    const isTrial = trialDays > 0;
    const trialStart = isTrial ? now.toISOString() : undefined;
    const trialEndDate = isTrial ? new Date(now.getTime() + trialDays * 86400000) : undefined;
    const trialEnd = trialEndDate ? trialEndDate.toISOString() : undefined;

    const periodStart = trialEndDate ?? now;
    const periodEnd = addInterval(periodStart, plan.interval, plan.intervalCount);

    const subscriptionId = `sub_${nanoid(16)}`;
    const subscription: Subscription = {
      id: subscriptionId,
      customerId: customer.id,
      planId: plan.id,
      status: isTrial ? "trialing" : "active",
      quantity,
      currentPeriodStart: periodStart.toISOString(),
      currentPeriodEnd: periodEnd.toISOString(),
      trialStart,
      trialEnd,
      cancelAtPeriodEnd: false,
      failedPaymentCount: 0,
      metadata: input.metadata,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    await this.storage.saveSubscription(subscription);

    let initialInvoice: Invoice | undefined;

    // If not in trial, generate and attempt the initial invoice
    if (!isTrial) {
      const planPriceCents = calculatePlanPrice(plan, quantity);
      const correlative = await this.storage.getNextInvoiceCorrelative();

      const invoice = createInvoice({
        customerId: customer.id,
        subscriptionId: subscription.id,
        correlativeNumber: correlative,
        currency: plan.currency,
        status: "open",
        dueDate: now,
        lineItems: [
          {
            description: `${plan.name} (${quantity} × ${toDecimal(plan.amountCents)} ${plan.currency})`,
            amount: toDecimal(planPriceCents),
            amountCents: planPriceCents,
            quantity: 1,
            periodStart: periodStart.toISOString(),
            periodEnd: periodEnd.toISOString(),
          },
        ],
      });

      // Attempt immediate charge if customer has a payment method
      const charge = await this.executeCharge(
        customer,
        invoice.amount,
        `Suscripción ${plan.name} - ${correlative}`
      );

      if (charge.success) {
        initialInvoice = markInvoiceAsPaid(invoice, charge.transactionId);
      } else {
        initialInvoice = invoice;
      }

      await this.storage.saveInvoice(initialInvoice);
    }

    return { subscription, invoice: initialInvoice };
  }

  async getSubscription(id: string): Promise<Subscription | null> {
    return this.storage.getSubscription(id);
  }

  async listSubscriptionsByCustomer(customerId: string): Promise<Subscription[]> {
    return this.storage.listSubscriptionsByCustomer(customerId);
  }

  async previewSubscriptionUpdate(
    subscriptionId: string,
    input: UpdateSubscriptionInput
  ): Promise<ProrationPreview> {
    const subscription = await this.storage.getSubscription(subscriptionId);
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`);
    }

    const currentPlan = await this.storage.getPlan(subscription.planId);
    if (!currentPlan) {
      throw new Error(`Current plan ${subscription.planId} not found`);
    }

    const targetPlanId = input.newPlanId ?? subscription.planId;
    const newPlan = await this.storage.getPlan(targetPlanId);
    if (!newPlan) {
      throw new Error(`Target plan ${targetPlanId} not found`);
    }

    return calculateProration({
      currentPlan,
      newPlan,
      currentQuantity: subscription.quantity,
      newQuantity: input.quantity ?? subscription.quantity,
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      changeDate: new Date(),
    });
  }

  async updateSubscription(
    subscriptionId: string,
    input: UpdateSubscriptionInput
  ): Promise<{ subscription: Subscription; invoice?: Invoice | undefined }> {
    const subscription = await this.storage.getSubscription(subscriptionId);
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`);
    }

    const currentPlan = await this.storage.getPlan(subscription.planId);
    if (!currentPlan) {
      throw new Error(`Current plan ${subscription.planId} not found`);
    }

    const targetPlanId = input.newPlanId ?? subscription.planId;
    const newPlan = await this.storage.getPlan(targetPlanId);
    if (!newPlan) {
      throw new Error(`Target plan ${targetPlanId} not found`);
    }

    const newQuantity = input.quantity ?? subscription.quantity;
    let invoice: Invoice | undefined;

    if (input.prorate !== false) {
      const proration = calculateProration({
        currentPlan,
        newPlan,
        currentQuantity: subscription.quantity,
        newQuantity,
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
      });

      if (proration.netAmountDueCents !== 0) {
        const correlative = await this.storage.getNextInvoiceCorrelative();
        invoice = createInvoice({
          customerId: subscription.customerId,
          subscriptionId: subscription.id,
          correlativeNumber: correlative,
          currency: newPlan.currency,
          status: "open",
          lineItems: [
            {
              description: `Ajuste prorrateado de ${currentPlan.name} a ${newPlan.name}`,
              amount: proration.netAmountDue,
              amountCents: proration.netAmountDueCents,
              quantity: 1,
              proration: true,
            },
          ],
        });

        await this.storage.saveInvoice(invoice);
      }
    }

    const updatedSubscription: Subscription = {
      ...subscription,
      planId: newPlan.id,
      quantity: newQuantity,
      metadata: input.metadata ?? subscription.metadata,
      updatedAt: new Date().toISOString(),
    };

    await this.storage.saveSubscription(updatedSubscription);

    return { subscription: updatedSubscription, invoice };
  }

  async cancelSubscription(
    subscriptionId: string,
    options: { atPeriodEnd?: boolean } = {}
  ): Promise<Subscription> {
    const subscription = await this.storage.getSubscription(subscriptionId);
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`);
    }

    const now = new Date().toISOString();

    if (options.atPeriodEnd) {
      const updated: Subscription = {
        ...subscription,
        cancelAtPeriodEnd: true,
        updatedAt: now,
      };
      await this.storage.saveSubscription(updated);
      return updated;
    }

    const updated: Subscription = {
      ...subscription,
      status: "canceled",
      canceledAt: now,
      endedAt: now,
      updatedAt: now,
    };

    await this.storage.saveSubscription(updated);
    if (this.dunning?.onSubscriptionCanceled) {
      await this.dunning.onSubscriptionCanceled(updated);
    }
    return updated;
  }

  async reactivateSubscription(subscriptionId: string): Promise<Subscription> {
    const subscription = await this.storage.getSubscription(subscriptionId);
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`);
    }

    if (subscription.status === "canceled") {
      throw new Error(
        "Cannot reactivate an immediately canceled subscription. Create a new one instead."
      );
    }

    const updated: Subscription = {
      ...subscription,
      cancelAtPeriodEnd: false,
      updatedAt: new Date().toISOString(),
    };

    await this.storage.saveSubscription(updated);
    return updated;
  }

  // --- Renewal & Dunning Lifecycle ---
  /**
   * Charges the next period of a subscription.
   *
   * Guarded so a retry, a scheduler overlap or a stale job cannot bill a
   * customer twice or bill a subscription that must not be charged:
   * - only `active` / `past_due` subscriptions are charged (a `canceled` or
   *   `unpaid` one is skipped),
   * - the current period must already have ended (`now >= currentPeriodEnd`),
   * - the call is idempotent per (subscription, period): an already paid
   *   renewal invoice for that period short-circuits the call, and concurrent
   *   calls for the same subscription share a single in-flight run.
   *
   * Skipped renewals return `success: false` with a non-persisted `void`
   * invoice, matching the existing cancel-at-period-end behavior.
   *
   * @param now Injectable clock (defaults to the current time); used by tests
   *   to renew a subscription whose period has already ended.
   */
  async processRenewal(
    subscriptionId: string,
    now: Date = new Date()
  ): Promise<{ success: boolean; subscription: Subscription; invoice: Invoice }> {
    const inFlight = this.renewalsInFlight.get(subscriptionId);
    if (inFlight) return inFlight;

    const run = this.runRenewal(subscriptionId, now).finally(() => {
      this.renewalsInFlight.delete(subscriptionId);
    });
    this.renewalsInFlight.set(subscriptionId, run);
    return run;
  }

  private async runRenewal(
    subscriptionId: string,
    now: Date
  ): Promise<{ success: boolean; subscription: Subscription; invoice: Invoice }> {
    const subscription = await this.storage.getSubscription(subscriptionId);
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`);
    }

    const customer = await this.storage.getCustomer(subscription.customerId);
    if (!customer) {
      throw new Error(`Customer ${subscription.customerId} not found`);
    }

    const plan = await this.storage.getPlan(subscription.planId);
    if (!plan) {
      throw new Error(`Plan ${subscription.planId} not found`);
    }

    // Check if subscription was set to cancel at period end
    if (subscription.cancelAtPeriodEnd) {
      const canceled = await this.cancelSubscription(subscription.id, { atPeriodEnd: false });
      const correlative = await this.storage.getNextInvoiceCorrelative();
      const emptyInvoice = createInvoice({
        customerId: customer.id,
        subscriptionId: subscription.id,
        correlativeNumber: correlative,
        lineItems: [],
        status: "void",
      });
      return { success: false, subscription: canceled, invoice: emptyInvoice };
    }

    // Never charge a subscription that is not billable: `canceled` and
    // `unpaid` (and the not-yet-started statuses) must be skipped instead of
    // being revived by a payment.
    if (!CHARGEABLE_SUBSCRIPTION_STATUSES.includes(subscription.status)) {
      return {
        success: false,
        subscription,
        invoice: this.voidRenewalInvoice(subscription, customer.id),
      };
    }

    const nextPeriodStart = new Date(subscription.currentPeriodEnd);

    // The period must have ended: renewing early would charge for time the
    // customer has not used yet.
    if (nextPeriodStart.getTime() > now.getTime()) {
      return {
        success: false,
        subscription,
        invoice: this.voidRenewalInvoice(subscription, customer.id),
      };
    }

    // Idempotency: a paid invoice covering this period means the renewal was
    // already charged (caller retried, job ran twice, ...).
    const alreadyCharged = await this.findPaidRenewalInvoice(subscription, nextPeriodStart);
    if (alreadyCharged) {
      return { success: true, subscription, invoice: alreadyCharged };
    }

    const nextPeriodEnd = addInterval(nextPeriodStart, plan.interval, plan.intervalCount);

    const planCostCents = calculatePlanPrice(plan, subscription.quantity);
    const correlative = await this.storage.getNextInvoiceCorrelative();

    let invoice = createInvoice({
      customerId: customer.id,
      subscriptionId: subscription.id,
      correlativeNumber: correlative,
      currency: plan.currency,
      status: "open",
      dueDate: nextPeriodStart,
      lineItems: [
        {
          description: `Renovación de ${plan.name} (${subscription.quantity} unid.)`,
          amount: toDecimal(planCostCents),
          amountCents: planCostCents,
          quantity: 1,
          periodStart: nextPeriodStart.toISOString(),
          periodEnd: nextPeriodEnd.toISOString(),
        },
      ],
    });

    const charge = await this.executeCharge(
      customer,
      invoice.amount,
      `Renovación ${plan.name} - ${correlative}`
    );

    const success = charge.success;
    const paymentIntentId = charge.transactionId;

    let updatedSub: Subscription;
    if (success) {
      invoice = markInvoiceAsPaid(invoice, paymentIntentId);
      updatedSub = handleSuccessfulPayment(subscription, nextPeriodStart, nextPeriodEnd);
    } else {
      const dunningResult = handleFailedPayment(subscription, this.dunning);
      updatedSub = dunningResult.updatedSubscription;
      if (this.dunning?.onFailedPayment) {
        await this.dunning.onFailedPayment(updatedSub, updatedSub.failedPaymentCount);
      }
    }

    await this.storage.saveInvoice(invoice);
    await this.storage.saveSubscription(updatedSub);

    return {
      success,
      subscription: updatedSub,
      invoice,
    };
  }

  /**
   * Returns the paid invoice that already covers `periodStart` for this
   * subscription, when one exists.
   */
  private async findPaidRenewalInvoice(
    subscription: Subscription,
    periodStart: Date
  ): Promise<Invoice | undefined> {
    const iso = periodStart.toISOString();
    const invoices = await this.storage.listInvoicesByCustomer(subscription.customerId);

    return invoices.find(
      (invoice) =>
        invoice.subscriptionId === subscription.id &&
        invoice.status === "paid" &&
        invoice.lineItems.some((item) => item.periodStart === iso)
    );
  }

  /**
   * Placeholder invoice for a skipped renewal. It is never persisted and does
   * not consume an invoice correlative, because nothing was billed.
   */
  private voidRenewalInvoice(subscription: Subscription, customerId: string): Invoice {
    return createInvoice({
      customerId,
      subscriptionId: subscription.id,
      correlativeNumber: "VOID",
      currency: "USD",
      lineItems: [],
      status: "void",
    });
  }

  // --- Customer Portal ---
  createPortalSession(customerId: string, returnUrl: string): PortalSession {
    return createPortalSession({
      customerId,
      secret: this.requirePortalSecret(),
      returnUrl,
      baseUrl: this.portalBaseUrl,
    });
  }

  verifyPortalSession(token: string) {
    return verifyPortalSession(token, this.requirePortalSecret());
  }
}

/**
 * Creates a configured BillingEngine instance.
 */
export function createBilling(config: BillingConfig): BillingEngine {
  return new BillingEngine(config);
}
