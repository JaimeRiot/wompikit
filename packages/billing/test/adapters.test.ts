import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import { MemoryAdapter } from "../src/adapters/memory.js";
import { PostgresAdapter, type PostgresClient } from "../src/adapters/postgres.js";
import { SqliteAdapter, type SqliteDatabase } from "../src/adapters/sqlite.js";
import type { Customer, Invoice, Plan, Subscription } from "../src/types.js";

const mockPlan: Plan = {
  id: "plan_test_mem",
  name: "Pro Tier",
  interval: "month",
  intervalCount: 1,
  amount: 29.0,
  amountCents: 2900,
  currency: "USD",
  pricingModel: "flat",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const mockCustomer: Customer = {
  id: "cus_test_mem",
  email: "billing@acme.com",
  name: "Acme Corp",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const mockSubscription: Subscription = {
  id: "sub_test_mem",
  customerId: mockCustomer.id,
  planId: mockPlan.id,
  status: "active",
  quantity: 1,
  currentPeriodStart: "2026-01-01T00:00:00Z",
  currentPeriodEnd: "2026-02-01T00:00:00Z",
  cancelAtPeriodEnd: false,
  failedPaymentCount: 0,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const mockInvoice: Invoice = {
  id: "inv_test_mem",
  customerId: mockCustomer.id,
  correlativeNumber: "INV-2026-00001",
  amount: 29.0,
  amountCents: 2900,
  currency: "USD",
  status: "paid",
  dueDate: "2026-01-01T00:00:00Z",
  lineItems: [],
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("Billing Storage Adapters", () => {
  describe("MemoryAdapter", () => {
    it("stores and retrieves plans, customers, subscriptions, and invoices", async () => {
      const adapter = new MemoryAdapter();

      // Plans
      await adapter.savePlan(mockPlan);
      const retrievedPlan = await adapter.getPlan(mockPlan.id);
      expect(retrievedPlan?.name).toBe(mockPlan.name);
      expect(await adapter.listPlans()).toHaveLength(1);

      // Customers
      await adapter.saveCustomer(mockCustomer);
      const retrievedCus = await adapter.getCustomer(mockCustomer.id);
      expect(retrievedCus?.email).toBe(mockCustomer.email);
      const retrievedByEmail = await adapter.getCustomerByEmail("BILLING@ACME.COM");
      expect(retrievedByEmail?.id).toBe(mockCustomer.id);

      // Subscriptions
      await adapter.saveSubscription(mockSubscription);
      const retrievedSub = await adapter.getSubscription(mockSubscription.id);
      expect(retrievedSub?.status).toBe("active");
      expect(await adapter.listSubscriptionsByCustomer(mockCustomer.id)).toHaveLength(1);
      expect(await adapter.listSubscriptions({ status: "active" })).toHaveLength(1);
      expect(await adapter.listSubscriptions({ status: "past_due" })).toHaveLength(0);

      // Invoices & Correlative
      await adapter.saveInvoice(mockInvoice);
      const retrievedInv = await adapter.getInvoice(mockInvoice.id);
      expect(retrievedInv?.amountCents).toBe(2900);
      expect(await adapter.listInvoicesByCustomer(mockCustomer.id)).toHaveLength(1);

      const correlative1 = await adapter.getNextInvoiceCorrelative();
      const correlative2 = await adapter.getNextInvoiceCorrelative();
      expect(correlative1).toBe("INV-2026-00001");
      expect(correlative2).toBe("INV-2026-00002");
    });
  });

  describe("SqliteAdapter", () => {
    it("initializes tables and runs statements", async () => {
      const execMock = vi.fn();
      const runMock = vi.fn();
      const getMock = vi.fn().mockReturnValue({ current_val: 5 });
      const allMock = vi.fn().mockReturnValue([]);
      const prepareMock = vi.fn().mockReturnValue({
        run: runMock,
        get: getMock,
        all: allMock,
      });

      const fakeDb: SqliteDatabase = {
        exec: execMock,
        prepare: prepareMock,
      };

      const adapter = new SqliteAdapter(fakeDb);
      expect(execMock).toHaveBeenCalled(); // initTables

      await adapter.savePlan(mockPlan);
      expect(prepareMock).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO wompikit_plans")
      );
      expect(runMock).toHaveBeenCalled();

      const nextNum = await adapter.getNextInvoiceCorrelative();
      expect(nextNum).toBe("INV-2026-00005");
    });
  });

  describe("SqliteAdapter tenant scoping", () => {
    it("filters reads by tenant and rejects cross-tenant writes", async () => {
      const adapter = new SqliteAdapter(new DatabaseSync(":memory:") as unknown as SqliteDatabase);

      const planA: Plan = { ...mockPlan, id: "plan_tenant_a" };
      const planB: Plan = { ...mockPlan, id: "plan_tenant_b" };

      await adapter.savePlan(planA, "tenant_a");
      await adapter.savePlan(planB, "tenant_b");

      expect((await adapter.getPlan(planA.id, "tenant_a"))?.id).toBe(planA.id);
      expect(await adapter.getPlan(planA.id, "tenant_b")).toBeNull();
      expect((await adapter.listPlans("tenant_a")).map((p) => p.id)).toEqual([planA.id]);
      expect((await adapter.listPlans("tenant_b")).map((p) => p.id)).toEqual([planB.id]);
      // Unscoped (legacy) reads still see everything.
      expect((await adapter.listPlans()).length).toBe(2);

      // A write from another tenant must not take over the row.
      await expect(adapter.savePlan({ ...planA, name: "Hijacked" }, "tenant_b")).rejects.toThrow(
        /belongs to another tenant/
      );
      expect((await adapter.getPlan(planA.id, "tenant_a"))?.name).toBe(planA.name);

      // Subscriptions are scoped the same way.
      await adapter.saveCustomer(mockCustomer, "tenant_a");
      await adapter.saveSubscription(mockSubscription, "tenant_a");

      expect(await adapter.getSubscription(mockSubscription.id, "tenant_b")).toBeNull();
      expect(await adapter.listSubscriptionsByCustomer(mockCustomer.id, "tenant_b")).toHaveLength(
        0
      );
      expect(await adapter.listSubscriptions({ tenantId: "tenant_b" })).toHaveLength(0);
      expect(await adapter.listSubscriptions({ tenantId: "tenant_a" })).toHaveLength(1);

      // Invoices too.
      await adapter.saveInvoice(mockInvoice, "tenant_a");
      expect(await adapter.getInvoice(mockInvoice.id, "tenant_b")).toBeNull();
      expect(await adapter.listInvoicesByCustomer(mockCustomer.id, "tenant_b")).toHaveLength(0);
    });
  });

  describe("PostgresAdapter", () => {
    it("executes standard SQL queries for tables and operations", async () => {
      const queryMock = vi.fn().mockResolvedValue({
        rows: [{ nextval: 12 }],
      });

      const fakePgClient: PostgresClient = {
        query: queryMock,
      };

      const adapter = new PostgresAdapter(fakePgClient);
      await adapter.initTables();
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("CREATE TABLE IF NOT EXISTS wompikit_plans")
      );

      await adapter.savePlan(mockPlan);
      expect(queryMock).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO wompikit_plans"),
        expect.any(Array)
      );

      const nextNum = await adapter.getNextInvoiceCorrelative();
      expect(nextNum).toBe("INV-2026-00012");
    });
  });
});
