import type {
  Customer,
  Invoice,
  Plan,
  SqliteAdapter,
  StorageAdapter,
  Subscription,
  SubscriptionStatus,
} from "@wompikit/billing";

/**
 * Tenant-scoped view over the shared billing storage.
 *
 * The billing engine (packages/billing) is tenant-agnostic: it only knows
 * entity ids. Handing it a raw SqliteAdapter would let tenant B read or mutate
 * tenant A's plans/customers/subscriptions/invoices by id (IDOR).
 *
 * This wrapper implements the same StorageAdapter contract but pins every call
 * to a single tenantId, which the SqliteAdapter applies as a SQL-level filter
 * (and stamps on writes). The engine therefore never sees another tenant's
 * rows, and a cross-tenant id surfaces as a regular "not found" error.
 *
 * This keeps the published @wompikit/billing public interface unchanged.
 */
export class TenantScopedStorage implements StorageAdapter {
  constructor(
    private readonly inner: SqliteAdapter,
    private readonly tenantId: string
  ) {}

  // Plans
  getPlan(id: string): Promise<Plan | null> {
    return this.inner.getPlan(id, this.tenantId);
  }

  savePlan(plan: Plan): Promise<void> {
    return this.inner.savePlan(plan, this.tenantId);
  }

  listPlans(): Promise<Plan[]> {
    return this.inner.listPlans(this.tenantId);
  }

  // Customers
  getCustomer(id: string): Promise<Customer | null> {
    return this.inner.getCustomer(id, this.tenantId);
  }

  getCustomerByEmail(email: string): Promise<Customer | null> {
    return this.inner.getCustomerByEmail(email, this.tenantId);
  }

  saveCustomer(customer: Customer): Promise<void> {
    return this.inner.saveCustomer(customer, this.tenantId);
  }

  // Subscriptions
  getSubscription(id: string): Promise<Subscription | null> {
    return this.inner.getSubscription(id, this.tenantId);
  }

  listSubscriptionsByCustomer(customerId: string): Promise<Subscription[]> {
    return this.inner.listSubscriptionsByCustomer(customerId, this.tenantId);
  }

  listSubscriptions(filter?: { status?: SubscriptionStatus | undefined }): Promise<Subscription[]> {
    return this.inner.listSubscriptions({ ...filter, tenantId: this.tenantId });
  }

  saveSubscription(subscription: Subscription): Promise<void> {
    return this.inner.saveSubscription(subscription, this.tenantId);
  }

  // Invoices
  getInvoice(id: string): Promise<Invoice | null> {
    return this.inner.getInvoice(id, this.tenantId);
  }

  listInvoicesByCustomer(customerId: string): Promise<Invoice[]> {
    return this.inner.listInvoicesByCustomer(customerId, this.tenantId);
  }

  saveInvoice(invoice: Invoice): Promise<void> {
    return this.inner.saveInvoice(invoice, this.tenantId);
  }

  getNextInvoiceCorrelative(): Promise<string> {
    return this.inner.getNextInvoiceCorrelative();
  }
}
