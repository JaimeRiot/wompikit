import { formatCorrelativeNumber } from "../invoices.js";
import type {
  Customer,
  Invoice,
  Plan,
  StorageAdapter,
  Subscription,
  SubscriptionStatus,
} from "../types.js";

/**
 * High-speed in-memory storage adapter for unit testing and local development.
 */
export class MemoryAdapter implements StorageAdapter {
  private plans = new Map<string, Plan>();
  private customers = new Map<string, Customer>();
  private subscriptions = new Map<string, Subscription>();
  private invoices = new Map<string, Invoice>();
  private invoiceSequence = 0;

  // Plans
  async getPlan(id: string): Promise<Plan | null> {
    const plan = this.plans.get(id);
    return plan ? structuredClone(plan) : null;
  }

  async savePlan(plan: Plan): Promise<void> {
    this.plans.set(plan.id, structuredClone(plan));
  }

  async listPlans(): Promise<Plan[]> {
    return Array.from(this.plans.values()).map((p) => structuredClone(p));
  }

  // Customers
  async getCustomer(id: string): Promise<Customer | null> {
    const customer = this.customers.get(id);
    return customer ? structuredClone(customer) : null;
  }

  async getCustomerByEmail(email: string): Promise<Customer | null> {
    for (const customer of this.customers.values()) {
      if (customer.email.toLowerCase() === email.toLowerCase()) {
        return structuredClone(customer);
      }
    }
    return null;
  }

  async saveCustomer(customer: Customer): Promise<void> {
    this.customers.set(customer.id, structuredClone(customer));
  }

  // Subscriptions
  async getSubscription(id: string): Promise<Subscription | null> {
    const sub = this.subscriptions.get(id);
    return sub ? structuredClone(sub) : null;
  }

  async listSubscriptionsByCustomer(customerId: string): Promise<Subscription[]> {
    const results: Subscription[] = [];
    for (const sub of this.subscriptions.values()) {
      if (sub.customerId === customerId) {
        results.push(structuredClone(sub));
      }
    }
    return results;
  }

  async listSubscriptions(filter?: { status?: SubscriptionStatus | undefined }): Promise<
    Subscription[]
  > {
    const all = Array.from(this.subscriptions.values());
    if (filter?.status) {
      return all.filter((s) => s.status === filter.status).map((s) => structuredClone(s));
    }
    return all.map((s) => structuredClone(s));
  }

  async saveSubscription(subscription: Subscription): Promise<void> {
    this.subscriptions.set(subscription.id, structuredClone(subscription));
  }

  // Invoices
  async getInvoice(id: string): Promise<Invoice | null> {
    const invoice = this.invoices.get(id);
    return invoice ? structuredClone(invoice) : null;
  }

  async listInvoicesByCustomer(customerId: string): Promise<Invoice[]> {
    const results: Invoice[] = [];
    for (const inv of this.invoices.values()) {
      if (inv.customerId === customerId) {
        results.push(structuredClone(inv));
      }
    }
    return results;
  }

  async saveInvoice(invoice: Invoice): Promise<void> {
    this.invoices.set(invoice.id, structuredClone(invoice));
  }

  async getNextInvoiceCorrelative(): Promise<string> {
    this.invoiceSequence += 1;
    return formatCorrelativeNumber(this.invoiceSequence);
  }

  /**
   * Resets all internal stores. Helpful between test runs.
   */
  clear(): void {
    this.plans.clear();
    this.customers.clear();
    this.subscriptions.clear();
    this.invoices.clear();
    this.invoiceSequence = 0;
  }
}
