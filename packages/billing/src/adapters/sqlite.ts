import { formatCorrelativeNumber } from "../invoices.js";
import type {
  Customer,
  Invoice,
  Plan,
  StorageAdapter,
  Subscription,
  SubscriptionStatus,
} from "../types.js";

export interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

export interface SqliteDatabase {
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatement;
}

type TenantScopedTable =
  | "wompikit_plans"
  | "wompikit_customers"
  | "wompikit_subscriptions"
  | "wompikit_invoices";

const TENANT_SCOPED_TABLES: TenantScopedTable[] = [
  "wompikit_plans",
  "wompikit_customers",
  "wompikit_subscriptions",
  "wompikit_invoices",
];

/**
 * SQLite storage adapter for the billing engine.
 *
 * Multi-tenancy: every billing method accepts an optional `tenantId` as its
 * last argument. When provided, reads are filtered by `tenant_id` and writes
 * are stamped with it; a write that would overwrite a row owned by a different
 * tenant is rejected. When omitted, the adapter keeps the historical unscoped
 * behavior so existing single-tenant consumers of @wompikit/billing are not
 * broken (the apps/api routes always pass a tenantId).
 *
 * Legacy rows written before this column existed have `tenant_id = NULL`; they
 * are treated as unowned and may be claimed by the first tenant that writes to
 * them, but they are never visible to a tenant-scoped read.
 *
 * Known limitation: `wompikit_customers.email` keeps its original global
 * UNIQUE constraint (relaxing it to UNIQUE(tenant_id, email) would require
 * rebuilding the table), so two tenants cannot register the same customer
 * email.
 */
export class SqliteAdapter implements StorageAdapter {
  constructor(private db: SqliteDatabase) {
    this.initTables();
  }

  initTables(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS wompikit_plans (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        name TEXT NOT NULL,
        interval TEXT NOT NULL,
        interval_count INTEGER NOT NULL,
        amount REAL NOT NULL,
        amount_cents INTEGER NOT NULL,
        currency TEXT NOT NULL,
        pricing_model TEXT NOT NULL,
        trial_days INTEGER,
        tiers TEXT,
        description TEXT,
        metadata TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_customers (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        phone TEXT,
        default_token_id TEXT,
        metadata TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_subscriptions (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        customer_id TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        status TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        current_period_start TEXT NOT NULL,
        current_period_end TEXT NOT NULL,
        trial_start TEXT,
        trial_end TEXT,
        cancel_at_period_end INTEGER NOT NULL,
        canceled_at TEXT,
        ended_at TEXT,
        failed_payment_count INTEGER NOT NULL,
        next_retry_at TEXT,
        metadata TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_invoices (
        id TEXT PRIMARY KEY,
        tenant_id TEXT,
        customer_id TEXT NOT NULL,
        subscription_id TEXT,
        correlative_number TEXT NOT NULL UNIQUE,
        amount REAL NOT NULL,
        amount_cents INTEGER NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL,
        due_date TEXT NOT NULL,
        paid_at TEXT,
        line_items TEXT NOT NULL,
        payment_intent_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wompikit_sequences (
        name TEXT PRIMARY KEY,
        current_val INTEGER NOT NULL
      );

      INSERT OR IGNORE INTO wompikit_sequences (name, current_val) VALUES ('invoices', 0);
    `);

    this.ensureTenantColumns();
  }

  /** Adds `tenant_id` to pre-existing tables created before tenant scoping. */
  private ensureTenantColumns(): void {
    for (const table of TENANT_SCOPED_TABLES) {
      const columns = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
        name?: unknown;
      }>;
      const hasTenantColumn = columns.some((column) => column.name === "tenant_id");
      if (!hasTenantColumn) {
        this.db.exec(`ALTER TABLE ${table} ADD COLUMN tenant_id TEXT`);
      }
    }
  }

  /** Returns the owning tenant of a row: undefined = no row, null = legacy row. */
  private getRowTenant(table: TenantScopedTable, id: string): string | null | undefined {
    const row = this.db.prepare(`SELECT tenant_id FROM ${table} WHERE id = ?`).get(id) as
      | { tenant_id?: string | null }
      | undefined;
    if (!row) return undefined;
    return row.tenant_id ?? null;
  }

  /** Rejects writes that would take over a row owned by a different tenant. */
  private assertWritableTenant(table: TenantScopedTable, id: string, tenantId?: string): void {
    if (tenantId === undefined) return;
    const owner = this.getRowTenant(table, id);
    if (owner !== undefined && owner !== null && owner !== tenantId) {
      throw new Error(`Record ${id} belongs to another tenant`);
    }
  }

  // Plans
  async getPlan(id: string, tenantId?: string): Promise<Plan | null> {
    const row = tenantId
      ? this.db
          .prepare("SELECT * FROM wompikit_plans WHERE id = ? AND tenant_id = ?")
          .get(id, tenantId)
      : this.db.prepare("SELECT * FROM wompikit_plans WHERE id = ?").get(id);
    if (!row) return null;
    return this.mapRowToPlan(row as Record<string, unknown>);
  }

  async savePlan(plan: Plan, tenantId?: string): Promise<void> {
    this.assertWritableTenant("wompikit_plans", plan.id, tenantId);
    this.db
      .prepare(`
      INSERT INTO wompikit_plans (
        id, tenant_id, name, interval, interval_count, amount, amount_cents, currency, pricing_model,
        trial_days, tiers, description, metadata, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        tenant_id = excluded.tenant_id,
        name = excluded.name,
        interval = excluded.interval,
        interval_count = excluded.interval_count,
        amount = excluded.amount,
        amount_cents = excluded.amount_cents,
        currency = excluded.currency,
        pricing_model = excluded.pricing_model,
        trial_days = excluded.trial_days,
        tiers = excluded.tiers,
        description = excluded.description,
        metadata = excluded.metadata,
        updated_at = excluded.updated_at
    `)
      .run(
        plan.id,
        tenantId ?? null,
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
        plan.updatedAt
      );
  }

  async listPlans(tenantId?: string): Promise<Plan[]> {
    const rows = tenantId
      ? (this.db
          .prepare("SELECT * FROM wompikit_plans WHERE tenant_id = ? ORDER BY created_at ASC")
          .all(tenantId) as Record<string, unknown>[])
      : (this.db.prepare("SELECT * FROM wompikit_plans ORDER BY created_at ASC").all() as Record<
          string,
          unknown
        >[]);
    return rows.map((r) => this.mapRowToPlan(r));
  }

  // Customers
  async getCustomer(id: string, tenantId?: string): Promise<Customer | null> {
    const row = tenantId
      ? this.db
          .prepare("SELECT * FROM wompikit_customers WHERE id = ? AND tenant_id = ?")
          .get(id, tenantId)
      : this.db.prepare("SELECT * FROM wompikit_customers WHERE id = ?").get(id);
    if (!row) return null;
    return this.mapRowToCustomer(row as Record<string, unknown>);
  }

  async getCustomerByEmail(email: string, tenantId?: string): Promise<Customer | null> {
    const row = tenantId
      ? this.db
          .prepare(
            "SELECT * FROM wompikit_customers WHERE LOWER(email) = LOWER(?) AND tenant_id = ?"
          )
          .get(email, tenantId)
      : this.db
          .prepare("SELECT * FROM wompikit_customers WHERE LOWER(email) = LOWER(?)")
          .get(email);
    if (!row) return null;
    return this.mapRowToCustomer(row as Record<string, unknown>);
  }

  async saveCustomer(customer: Customer, tenantId?: string): Promise<void> {
    this.assertWritableTenant("wompikit_customers", customer.id, tenantId);
    this.db
      .prepare(`
      INSERT INTO wompikit_customers (
        id, tenant_id, email, name, phone, default_token_id, metadata, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        tenant_id = excluded.tenant_id,
        email = excluded.email,
        name = excluded.name,
        phone = excluded.phone,
        default_token_id = excluded.default_token_id,
        metadata = excluded.metadata,
        updated_at = excluded.updated_at
    `)
      .run(
        customer.id,
        tenantId ?? null,
        customer.email,
        customer.name,
        customer.phone ?? null,
        customer.defaultTokenId ?? null,
        customer.metadata ? JSON.stringify(customer.metadata) : null,
        customer.createdAt,
        customer.updatedAt
      );
  }

  // Subscriptions
  async getSubscription(id: string, tenantId?: string): Promise<Subscription | null> {
    const row = tenantId
      ? this.db
          .prepare("SELECT * FROM wompikit_subscriptions WHERE id = ? AND tenant_id = ?")
          .get(id, tenantId)
      : this.db.prepare("SELECT * FROM wompikit_subscriptions WHERE id = ?").get(id);
    if (!row) return null;
    return this.mapRowToSubscription(row as Record<string, unknown>);
  }

  async listSubscriptionsByCustomer(
    customerId: string,
    tenantId?: string
  ): Promise<Subscription[]> {
    const rows = tenantId
      ? (this.db
          .prepare(
            "SELECT * FROM wompikit_subscriptions WHERE customer_id = ? AND tenant_id = ? ORDER BY created_at DESC"
          )
          .all(customerId, tenantId) as Record<string, unknown>[])
      : (this.db
          .prepare(
            "SELECT * FROM wompikit_subscriptions WHERE customer_id = ? ORDER BY created_at DESC"
          )
          .all(customerId) as Record<string, unknown>[]);
    return rows.map((r) => this.mapRowToSubscription(r));
  }

  async listSubscriptions(filter?: {
    status?: SubscriptionStatus | undefined;
    tenantId?: string | undefined;
  }): Promise<Subscription[]> {
    const where: string[] = [];
    const params: unknown[] = [];
    if (filter?.status) {
      where.push("status = ?");
      params.push(filter.status);
    }
    if (filter?.tenantId) {
      where.push("tenant_id = ?");
      params.push(filter.tenantId);
    }

    const sql = `SELECT * FROM wompikit_subscriptions${
      where.length > 0 ? ` WHERE ${where.join(" AND ")}` : ""
    } ORDER BY created_at DESC`;

    const rows = this.db.prepare(sql).all(...params) as Record<string, unknown>[];
    return rows.map((r) => this.mapRowToSubscription(r));
  }

  async saveSubscription(subscription: Subscription, tenantId?: string): Promise<void> {
    this.assertWritableTenant("wompikit_subscriptions", subscription.id, tenantId);
    this.db
      .prepare(`
      INSERT INTO wompikit_subscriptions (
        id, tenant_id, customer_id, plan_id, status, quantity, current_period_start, current_period_end,
        trial_start, trial_end, cancel_at_period_end, canceled_at, ended_at,
        failed_payment_count, next_retry_at, metadata, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        tenant_id = excluded.tenant_id,
        customer_id = excluded.customer_id,
        plan_id = excluded.plan_id,
        status = excluded.status,
        quantity = excluded.quantity,
        current_period_start = excluded.current_period_start,
        current_period_end = excluded.current_period_end,
        trial_start = excluded.trial_start,
        trial_end = excluded.trial_end,
        cancel_at_period_end = excluded.cancel_at_period_end,
        canceled_at = excluded.canceled_at,
        ended_at = excluded.ended_at,
        failed_payment_count = excluded.failed_payment_count,
        next_retry_at = excluded.next_retry_at,
        metadata = excluded.metadata,
        updated_at = excluded.updated_at
    `)
      .run(
        subscription.id,
        tenantId ?? null,
        subscription.customerId,
        subscription.planId,
        subscription.status,
        subscription.quantity,
        subscription.currentPeriodStart,
        subscription.currentPeriodEnd,
        subscription.trialStart ?? null,
        subscription.trialEnd ?? null,
        subscription.cancelAtPeriodEnd ? 1 : 0,
        subscription.canceledAt ?? null,
        subscription.endedAt ?? null,
        subscription.failedPaymentCount,
        subscription.nextRetryAt ?? null,
        subscription.metadata ? JSON.stringify(subscription.metadata) : null,
        subscription.createdAt,
        subscription.updatedAt
      );
  }

  // Invoices
  async getInvoice(id: string, tenantId?: string): Promise<Invoice | null> {
    const row = tenantId
      ? this.db
          .prepare("SELECT * FROM wompikit_invoices WHERE id = ? AND tenant_id = ?")
          .get(id, tenantId)
      : this.db.prepare("SELECT * FROM wompikit_invoices WHERE id = ?").get(id);
    if (!row) return null;
    return this.mapRowToInvoice(row as Record<string, unknown>);
  }

  async listInvoicesByCustomer(customerId: string, tenantId?: string): Promise<Invoice[]> {
    const rows = tenantId
      ? (this.db
          .prepare(
            "SELECT * FROM wompikit_invoices WHERE customer_id = ? AND tenant_id = ? ORDER BY created_at DESC"
          )
          .all(customerId, tenantId) as Record<string, unknown>[])
      : (this.db
          .prepare("SELECT * FROM wompikit_invoices WHERE customer_id = ? ORDER BY created_at DESC")
          .all(customerId) as Record<string, unknown>[]);
    return rows.map((r) => this.mapRowToInvoice(r));
  }

  async saveInvoice(invoice: Invoice, tenantId?: string): Promise<void> {
    this.assertWritableTenant("wompikit_invoices", invoice.id, tenantId);
    this.db
      .prepare(`
      INSERT INTO wompikit_invoices (
        id, tenant_id, customer_id, subscription_id, correlative_number, amount, amount_cents,
        currency, status, due_date, paid_at, line_items, payment_intent_id,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        tenant_id = excluded.tenant_id,
        customer_id = excluded.customer_id,
        subscription_id = excluded.subscription_id,
        correlative_number = excluded.correlative_number,
        amount = excluded.amount,
        amount_cents = excluded.amount_cents,
        currency = excluded.currency,
        status = excluded.status,
        due_date = excluded.due_date,
        paid_at = excluded.paid_at,
        line_items = excluded.line_items,
        payment_intent_id = excluded.payment_intent_id,
        updated_at = excluded.updated_at
    `)
      .run(
        invoice.id,
        tenantId ?? null,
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
        invoice.updatedAt
      );
  }

  /**
   * Invoice correlatives are a single global sequence (shared by all tenants),
   * matching the previous behavior; they are receipt numbers, not tenant data.
   */
  async getNextInvoiceCorrelative(): Promise<string> {
    this.db
      .prepare(
        "UPDATE wompikit_sequences SET current_val = current_val + 1 WHERE name = 'invoices'"
      )
      .run();
    const row = this.db
      .prepare("SELECT current_val FROM wompikit_sequences WHERE name = 'invoices'")
      .get() as { current_val: number };
    return formatCorrelativeNumber(row.current_val);
  }

  private mapRowToPlan(r: Record<string, unknown>): Plan {
    return {
      id: r.id as string,
      name: r.name as string,
      interval: r.interval as Plan["interval"],
      intervalCount: Number(r.interval_count),
      amount: Number(r.amount),
      amountCents: Number(r.amount_cents),
      currency: r.currency as string,
      pricingModel: r.pricing_model as Plan["pricingModel"],
      trialDays: r.trial_days !== null ? Number(r.trial_days) : undefined,
      tiers: r.tiers ? JSON.parse(r.tiers as string) : undefined,
      description: r.description ? (r.description as string) : undefined,
      metadata: r.metadata ? JSON.parse(r.metadata as string) : undefined,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
    };
  }

  private mapRowToCustomer(r: Record<string, unknown>): Customer {
    return {
      id: r.id as string,
      email: r.email as string,
      name: r.name as string,
      phone: r.phone ? (r.phone as string) : undefined,
      defaultTokenId: r.default_token_id ? (r.default_token_id as string) : undefined,
      metadata: r.metadata ? JSON.parse(r.metadata as string) : undefined,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
    };
  }

  private mapRowToSubscription(r: Record<string, unknown>): Subscription {
    return {
      id: r.id as string,
      customerId: r.customer_id as string,
      planId: r.plan_id as string,
      status: r.status as SubscriptionStatus,
      quantity: Number(r.quantity),
      currentPeriodStart: r.current_period_start as string,
      currentPeriodEnd: r.current_period_end as string,
      trialStart: r.trial_start ? (r.trial_start as string) : undefined,
      trialEnd: r.trial_end ? (r.trial_end as string) : undefined,
      cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
      canceledAt: r.canceled_at ? (r.canceled_at as string) : undefined,
      endedAt: r.ended_at ? (r.ended_at as string) : undefined,
      failedPaymentCount: Number(r.failed_payment_count),
      nextRetryAt: r.next_retry_at ? (r.next_retry_at as string) : undefined,
      metadata: r.metadata ? JSON.parse(r.metadata as string) : undefined,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
    };
  }

  private mapRowToInvoice(r: Record<string, unknown>): Invoice {
    return {
      id: r.id as string,
      customerId: r.customer_id as string,
      subscriptionId: r.subscription_id ? (r.subscription_id as string) : undefined,
      correlativeNumber: r.correlative_number as string,
      amount: Number(r.amount),
      amountCents: Number(r.amount_cents),
      currency: r.currency as string,
      status: r.status as Invoice["status"],
      dueDate: r.due_date as string,
      paidAt: r.paid_at ? (r.paid_at as string) : undefined,
      lineItems: JSON.parse(r.line_items as string),
      paymentIntentId: r.payment_intent_id ? (r.payment_intent_id as string) : undefined,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
    };
  }
}
