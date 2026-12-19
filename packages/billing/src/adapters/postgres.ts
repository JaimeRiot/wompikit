import { formatCorrelativeNumber } from "../invoices.js";
import type {
  Customer,
  Invoice,
  Plan,
  StorageAdapter,
  Subscription,
  SubscriptionStatus,
} from "../types.js";

export interface PostgresQueryResult<T = Record<string, unknown>> {
  rows: T[];
}

export interface PostgresClient {
  query<T = Record<string, unknown>>(
    text: string,
    params?: unknown[]
  ): Promise<PostgresQueryResult<T>>;
}

export class PostgresAdapter implements StorageAdapter {
  constructor(private client: PostgresClient) {}

  async initTables(): Promise<void> {
    await this.client.query(`
      CREATE TABLE IF NOT EXISTS wompikit_plans (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        interval VARCHAR(32) NOT NULL,
        interval_count INTEGER NOT NULL,
        amount NUMERIC(12, 2) NOT NULL,
        amount_cents INTEGER NOT NULL,
        currency VARCHAR(8) NOT NULL,
        pricing_model VARCHAR(32) NOT NULL,
        trial_days INTEGER,
        tiers JSONB,
        description TEXT,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_customers (
        id VARCHAR(64) PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL,
        phone VARCHAR(64),
        default_token_id VARCHAR(128),
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_subscriptions (
        id VARCHAR(64) PRIMARY KEY,
        customer_id VARCHAR(64) NOT NULL REFERENCES wompikit_customers(id),
        plan_id VARCHAR(64) NOT NULL REFERENCES wompikit_plans(id),
        status VARCHAR(32) NOT NULL,
        quantity INTEGER NOT NULL,
        current_period_start TIMESTAMPTZ NOT NULL,
        current_period_end TIMESTAMPTZ NOT NULL,
        trial_start TIMESTAMPTZ,
        trial_end TIMESTAMPTZ,
        cancel_at_period_end BOOLEAN NOT NULL,
        canceled_at TIMESTAMPTZ,
        ended_at TIMESTAMPTZ,
        failed_payment_count INTEGER NOT NULL,
        next_retry_at TIMESTAMPTZ,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_invoices (
        id VARCHAR(64) PRIMARY KEY,
        customer_id VARCHAR(64) NOT NULL REFERENCES wompikit_customers(id),
        subscription_id VARCHAR(64),
        correlative_number VARCHAR(64) NOT NULL UNIQUE,
        amount NUMERIC(12, 2) NOT NULL,
        amount_cents INTEGER NOT NULL,
        currency VARCHAR(8) NOT NULL,
        status VARCHAR(32) NOT NULL,
        due_date TIMESTAMPTZ NOT NULL,
        paid_at TIMESTAMPTZ,
        line_items JSONB NOT NULL,
        payment_intent_id VARCHAR(128),
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );

      CREATE SEQUENCE IF NOT EXISTS wompikit_invoice_seq START WITH 1;
    `);
  }

  // Plans
  async getPlan(id: string): Promise<Plan | null> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_plans WHERE id = $1",
      [id]
    );
    if (!res.rows[0]) return null;
    return this.mapRowToPlan(res.rows[0]);
  }

  async savePlan(plan: Plan): Promise<void> {
    await this.client.query(
      `
      INSERT INTO wompikit_plans (
        id, name, interval, interval_count, amount, amount_cents, currency, pricing_model,
        trial_days, tiers, description, metadata, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        interval = EXCLUDED.interval,
        interval_count = EXCLUDED.interval_count,
        amount = EXCLUDED.amount,
        amount_cents = EXCLUDED.amount_cents,
        currency = EXCLUDED.currency,
        pricing_model = EXCLUDED.pricing_model,
        trial_days = EXCLUDED.trial_days,
        tiers = EXCLUDED.tiers,
        description = EXCLUDED.description,
        metadata = EXCLUDED.metadata,
        updated_at = EXCLUDED.updated_at
      `,
      [
        plan.id,
        plan.name,
        plan.interval,
        plan.intervalCount,
        plan.amount,
        plan.amountCents,
        plan.currency,
        plan.pricingModel,
        plan.trialDays ?? null,
        plan.tiers ? JSON.stringify(plan.tiers) : null,
        plan.description ?? null,
        plan.metadata ? JSON.stringify(plan.metadata) : null,
        plan.createdAt,
        plan.updatedAt,
      ]
    );
  }

  async listPlans(): Promise<Plan[]> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_plans ORDER BY created_at ASC"
    );
    return res.rows.map((r) => this.mapRowToPlan(r));
  }

  // Customers
  async getCustomer(id: string): Promise<Customer | null> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_customers WHERE id = $1",
      [id]
    );
    if (!res.rows[0]) return null;
    return this.mapRowToCustomer(res.rows[0]);
  }

  async getCustomerByEmail(email: string): Promise<Customer | null> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_customers WHERE LOWER(email) = LOWER($1)",
      [email]
    );
    if (!res.rows[0]) return null;
    return this.mapRowToCustomer(res.rows[0]);
  }

  async saveCustomer(customer: Customer): Promise<void> {
    await this.client.query(
      `
      INSERT INTO wompikit_customers (
        id, email, name, phone, default_token_id, metadata, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        name = EXCLUDED.name,
        phone = EXCLUDED.phone,
        default_token_id = EXCLUDED.default_token_id,
        metadata = EXCLUDED.metadata,
        updated_at = EXCLUDED.updated_at
      `,
      [
        customer.id,
        customer.email,
        customer.name,
        customer.phone ?? null,
        customer.defaultTokenId ?? null,
        customer.metadata ? JSON.stringify(customer.metadata) : null,
        customer.createdAt,
        customer.updatedAt,
      ]
    );
  }

  // Subscriptions
  async getSubscription(id: string): Promise<Subscription | null> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_subscriptions WHERE id = $1",
      [id]
    );
    if (!res.rows[0]) return null;
    return this.mapRowToSubscription(res.rows[0]);
  }

  async listSubscriptionsByCustomer(customerId: string): Promise<Subscription[]> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_subscriptions WHERE customer_id = $1 ORDER BY created_at DESC",
      [customerId]
    );
    return res.rows.map((r) => this.mapRowToSubscription(r));
  }

  async listSubscriptions(filter?: { status?: SubscriptionStatus | undefined }): Promise<
    Subscription[]
  > {
    let res: PostgresQueryResult<Record<string, unknown>>;
    if (filter?.status) {
      res = await this.client.query<Record<string, unknown>>(
        "SELECT * FROM wompikit_subscriptions WHERE status = $1 ORDER BY created_at DESC",
        [filter.status]
      );
    } else {
      res = await this.client.query<Record<string, unknown>>(
        "SELECT * FROM wompikit_subscriptions ORDER BY created_at DESC"
      );
    }
    return res.rows.map((r) => this.mapRowToSubscription(r));
  }

  async saveSubscription(sub: Subscription): Promise<void> {
    await this.client.query(
      `
      INSERT INTO wompikit_subscriptions (
        id, customer_id, plan_id, status, quantity, current_period_start, current_period_end,
        trial_start, trial_end, cancel_at_period_end, canceled_at, ended_at,
        failed_payment_count, next_retry_at, metadata, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      ON CONFLICT (id) DO UPDATE SET
        customer_id = EXCLUDED.customer_id,
        plan_id = EXCLUDED.plan_id,
        status = EXCLUDED.status,
        quantity = EXCLUDED.quantity,
        current_period_start = EXCLUDED.current_period_start,
        current_period_end = EXCLUDED.current_period_end,
        trial_start = EXCLUDED.trial_start,
        trial_end = EXCLUDED.trial_end,
        cancel_at_period_end = EXCLUDED.cancel_at_period_end,
        canceled_at = EXCLUDED.canceled_at,
        ended_at = EXCLUDED.ended_at,
        failed_payment_count = EXCLUDED.failed_payment_count,
        next_retry_at = EXCLUDED.next_retry_at,
        metadata = EXCLUDED.metadata,
        updated_at = EXCLUDED.updated_at
      `,
      [
        sub.id,
        sub.customerId,
        sub.planId,
        sub.status,
        sub.quantity,
        sub.currentPeriodStart,
        sub.currentPeriodEnd,
        sub.trialStart ?? null,
        sub.trialEnd ?? null,
        sub.cancelAtPeriodEnd,
        sub.canceledAt ?? null,
        sub.endedAt ?? null,
        sub.failedPaymentCount,
        sub.nextRetryAt ?? null,
        sub.metadata ? JSON.stringify(sub.metadata) : null,
        sub.createdAt,
        sub.updatedAt,
      ]
    );
  }

  // Invoices
  async getInvoice(id: string): Promise<Invoice | null> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_invoices WHERE id = $1",
      [id]
    );
    if (!res.rows[0]) return null;
    return this.mapRowToInvoice(res.rows[0]);
  }

  async listInvoicesByCustomer(customerId: string): Promise<Invoice[]> {
    const res = await this.client.query<Record<string, unknown>>(
      "SELECT * FROM wompikit_invoices WHERE customer_id = $1 ORDER BY created_at DESC",
      [customerId]
    );
    return res.rows.map((r) => this.mapRowToInvoice(r));
  }

  async saveInvoice(invoice: Invoice): Promise<void> {
    await this.client.query(
      `
      INSERT INTO wompikit_invoices (
        id, customer_id, subscription_id, correlative_number, amount, amount_cents,
        currency, status, due_date, paid_at, line_items, payment_intent_id,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (id) DO UPDATE SET
        customer_id = EXCLUDED.customer_id,
        subscription_id = EXCLUDED.subscription_id,
        correlative_number = EXCLUDED.correlative_number,
        amount = EXCLUDED.amount,
        amount_cents = EXCLUDED.amount_cents,
        currency = EXCLUDED.currency,
        status = EXCLUDED.status,
        due_date = EXCLUDED.due_date,
        paid_at = EXCLUDED.paid_at,
        line_items = EXCLUDED.line_items,
        payment_intent_id = EXCLUDED.payment_intent_id,
        updated_at = EXCLUDED.updated_at
      `,
      [
        invoice.id,
        invoice.customerId,
        invoice.subscriptionId ?? null,
        invoice.correlativeNumber,
        invoice.amount,
        invoice.amountCents,
        invoice.currency,
        invoice.status,
        invoice.dueDate,
        invoice.paidAt ?? null,
        JSON.stringify(invoice.lineItems),
        invoice.paymentIntentId ?? null,
        invoice.createdAt,
        invoice.updatedAt,
      ]
    );
  }

  async getNextInvoiceCorrelative(): Promise<string> {
    const res = await this.client.query<{ nextval: string | number }>(
      "SELECT nextval('wompikit_invoice_seq') as nextval"
    );
    const seq = Number(res.rows[0]?.nextval ?? 1);
    return formatCorrelativeNumber(seq);
  }

  private mapRowToPlan(r: Record<string, unknown>): Plan {
    return {
      id: String(r.id),
      name: String(r.name),
      interval: r.interval as Plan["interval"],
      intervalCount: Number(r.interval_count),
      amount: Number(r.amount),
      amountCents: Number(r.amount_cents),
      currency: String(r.currency),
      pricingModel: r.pricing_model as Plan["pricingModel"],
      trialDays:
        r.trial_days !== null && r.trial_days !== undefined ? Number(r.trial_days) : undefined,
      tiers: r.tiers
        ? typeof r.tiers === "string"
          ? JSON.parse(r.tiers)
          : (r.tiers as Plan["tiers"])
        : undefined,
      description: r.description ? String(r.description) : undefined,
      metadata: r.metadata
        ? typeof r.metadata === "string"
          ? JSON.parse(r.metadata)
          : (r.metadata as Record<string, unknown>)
        : undefined,
      createdAt: new Date(r.created_at as string | number | Date).toISOString(),
      updatedAt: new Date(r.updated_at as string | number | Date).toISOString(),
    };
  }

  private mapRowToCustomer(r: Record<string, unknown>): Customer {
    return {
      id: String(r.id),
      email: String(r.email),
      name: String(r.name),
      phone: r.phone ? String(r.phone) : undefined,
      defaultTokenId: r.default_token_id ? String(r.default_token_id) : undefined,
      metadata: r.metadata
        ? typeof r.metadata === "string"
          ? JSON.parse(r.metadata)
          : (r.metadata as Record<string, unknown>)
        : undefined,
      createdAt: new Date(r.created_at as string | number | Date).toISOString(),
      updatedAt: new Date(r.updated_at as string | number | Date).toISOString(),
    };
  }

  private mapRowToSubscription(r: Record<string, unknown>): Subscription {
    return {
      id: String(r.id),
      customerId: String(r.customer_id),
      planId: String(r.plan_id),
      status: r.status as SubscriptionStatus,
      quantity: Number(r.quantity),
      currentPeriodStart: new Date(r.current_period_start as string | number | Date).toISOString(),
      currentPeriodEnd: new Date(r.current_period_end as string | number | Date).toISOString(),
      trialStart: r.trial_start
        ? new Date(r.trial_start as string | number | Date).toISOString()
        : undefined,
      trialEnd: r.trial_end
        ? new Date(r.trial_end as string | number | Date).toISOString()
        : undefined,
      cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
      canceledAt: r.canceled_at
        ? new Date(r.canceled_at as string | number | Date).toISOString()
        : undefined,
      endedAt: r.ended_at
        ? new Date(r.ended_at as string | number | Date).toISOString()
        : undefined,
      failedPaymentCount: Number(r.failed_payment_count),
      nextRetryAt: r.next_retry_at
        ? new Date(r.next_retry_at as string | number | Date).toISOString()
        : undefined,
      metadata: r.metadata
        ? typeof r.metadata === "string"
          ? JSON.parse(r.metadata)
          : (r.metadata as Record<string, unknown>)
        : undefined,
      createdAt: new Date(r.created_at as string | number | Date).toISOString(),
      updatedAt: new Date(r.updated_at as string | number | Date).toISOString(),
    };
  }

  private mapRowToInvoice(r: Record<string, unknown>): Invoice {
    return {
      id: String(r.id),
      customerId: String(r.customer_id),
      subscriptionId: r.subscription_id ? String(r.subscription_id) : undefined,
      correlativeNumber: String(r.correlative_number),
      amount: Number(r.amount),
      amountCents: Number(r.amount_cents),
      currency: String(r.currency),
      status: r.status as Invoice["status"],
      dueDate: new Date(r.due_date as string | number | Date).toISOString(),
      paidAt: r.paid_at ? new Date(r.paid_at as string | number | Date).toISOString() : undefined,
      lineItems:
        typeof r.line_items === "string"
          ? JSON.parse(r.line_items)
          : (r.line_items as Invoice["lineItems"]),
      paymentIntentId: r.payment_intent_id ? String(r.payment_intent_id) : undefined,
      createdAt: new Date(r.created_at as string | number | Date).toISOString(),
      updatedAt: new Date(r.updated_at as string | number | Date).toISOString(),
    };
  }
}
