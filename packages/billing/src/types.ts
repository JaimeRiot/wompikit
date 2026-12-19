/**
 * @wompikit/billing - Canonical TypeScript types
 */

export type PlanInterval = "day" | "week" | "month" | "year";

export type PricingModel = "flat" | "per_seat" | "tiered" | "usage";

export interface PlanTier {
  upTo: number | null; // null represents the unbounded tier (infinity)
  unitAmount: number;
  flatAmount?: number | undefined;
}

export interface Plan {
  id: string;
  name: string;
  interval: PlanInterval;
  intervalCount: number;
  amount: number;
  amountCents: number;
  currency: string;
  pricingModel: PricingModel;
  trialDays?: number | undefined;
  tiers?: PlanTier[] | undefined;
  description?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlanInput {
  id?: string | undefined;
  name: string;
  interval: PlanInterval;
  intervalCount?: number | undefined;
  amount: number;
  currency?: string | undefined;
  pricingModel?: PricingModel | undefined;
  trialDays?: number | undefined;
  tiers?: PlanTier[] | undefined;
  description?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export interface Customer {
  id: string;
  email: string;
  name: string;
  phone?: string | undefined;
  defaultTokenId?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomerInput {
  id?: string | undefined;
  email: string;
  name: string;
  phone?: string | undefined;
  defaultTokenId?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export type SubscriptionStatus =
  | "created"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired";

export interface Subscription {
  id: string;
  customerId: string;
  planId: string;
  status: SubscriptionStatus;
  quantity: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialStart?: string | undefined;
  trialEnd?: string | undefined;
  cancelAtPeriodEnd: boolean;
  canceledAt?: string | undefined;
  endedAt?: string | undefined;
  failedPaymentCount: number;
  nextRetryAt?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSubscriptionInput {
  customerId: string;
  planId: string;
  quantity?: number | undefined;
  trialDays?: number | undefined;
  startDate?: Date | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export interface UpdateSubscriptionInput {
  newPlanId?: string | undefined;
  quantity?: number | undefined;
  prorate?: boolean | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export type InvoiceStatus = "draft" | "open" | "paid" | "void" | "uncollectible";

export interface InvoiceLineItem {
  id: string;
  description: string;
  amount: number;
  amountCents: number;
  quantity: number;
  proration?: boolean | undefined;
  periodStart?: string | undefined;
  periodEnd?: string | undefined;
}

export interface Invoice {
  id: string;
  customerId: string;
  subscriptionId?: string | undefined;
  correlativeNumber: string;
  amount: number;
  amountCents: number;
  currency: string;
  status: InvoiceStatus;
  dueDate: string;
  paidAt?: string | undefined;
  lineItems: InvoiceLineItem[];
  paymentIntentId?: string | undefined;
  createdAt: string;
  updatedAt: string;
}

export interface ProrationPreview {
  unusedAmount: number;
  unusedAmountCents: number;
  newAmount: number;
  newAmountCents: number;
  netAmountDue: number;
  netAmountDueCents: number;
  prorationDate: string;
}

export interface DunningConfig {
  retries: number[]; // e.g. [0, 3, 5, 7] days
  maxAttempts?: number | undefined;
  onFailedPayment?:
    | ((subscription: Subscription, attemptNumber: number) => Promise<void> | void)
    | undefined;
  onSubscriptionCanceled?: ((subscription: Subscription) => Promise<void> | void) | undefined;
}

export interface StorageAdapter {
  // Plans
  getPlan(id: string): Promise<Plan | null>;
  savePlan(plan: Plan): Promise<void>;
  listPlans(): Promise<Plan[]>;

  // Customers
  getCustomer(id: string): Promise<Customer | null>;
  getCustomerByEmail(email: string): Promise<Customer | null>;
  saveCustomer(customer: Customer): Promise<void>;

  // Subscriptions
  getSubscription(id: string): Promise<Subscription | null>;
  listSubscriptionsByCustomer(customerId: string): Promise<Subscription[]>;
  listSubscriptions(filter?: { status?: SubscriptionStatus | undefined }): Promise<Subscription[]>;
  saveSubscription(subscription: Subscription): Promise<void>;

  // Invoices
  getInvoice(id: string): Promise<Invoice | null>;
  listInvoicesByCustomer(customerId: string): Promise<Invoice[]>;
  saveInvoice(invoice: Invoice): Promise<void>;
  getNextInvoiceCorrelative(): Promise<string>;
}
