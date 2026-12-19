import { SqliteAdapter } from "@wompikit/billing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.js";
import { sqlite } from "../src/db/index.js";
import { getPortalSecret } from "../src/utils/portal.js";

const PASSWORD = "Password123!";
let counter = 0;

const adapter = new SqliteAdapter(sqlite);

async function registerTenant(prefix: string): Promise<{ token: string; tenantId: string }> {
  counter += 1;
  const email = `${prefix}_${Date.now()}_${counter}@acme.sv`;
  const res = await app.request("/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      name: "Isolation Tester",
      organizationName: `${prefix} Corp`,
    }),
  });
  expect(res.status).toBe(201);
  const data = await res.json();
  return { token: data.token as string, tenantId: data.tenant.id as string };
}

async function createPlan(token: string, name: string): Promise<{ id: string }> {
  const res = await app.request("/v1/billing/plans", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, interval: "month", amount: 49.99, currency: "USD" }),
  });
  expect(res.status).toBe(201);
  const data = await res.json();
  return data.plan as { id: string };
}

async function createCustomer(tenantId: string, id: string, email: string): Promise<void> {
  const now = new Date().toISOString();
  await adapter.saveCustomer(
    { id, email, name: "Customer", createdAt: now, updatedAt: now },
    tenantId
  );
}

describe("Cross-tenant isolation in billing and analytics", () => {
  it("keeps plans, subscriptions, invoices and analytics scoped to the owning tenant", async () => {
    const tenantA = await registerTenant("iso_a");
    const tenantB = await registerTenant("iso_b");

    // --- Plans ---------------------------------------------------------
    const planA = await createPlan(tenantA.token, "Tenant A Plan");
    const planB = await createPlan(tenantB.token, "Tenant B Plan");

    const listA = await (
      await app.request("/v1/billing/plans", {
        headers: { Authorization: `Bearer ${tenantA.token}` },
      })
    ).json();
    const listB = await (
      await app.request("/v1/billing/plans", {
        headers: { Authorization: `Bearer ${tenantB.token}` },
      })
    ).json();

    expect(listA.plans.map((p: { id: string }) => p.id)).toEqual([planA.id]);
    expect(listB.plans.map((p: { id: string }) => p.id)).toEqual([planB.id]);

    // --- Subscriptions -------------------------------------------------
    const customerA = `cus_iso_a_${Date.now()}`;
    await createCustomer(tenantA.tenantId, customerA, `customer_a_${Date.now()}@acme.sv`);

    const createSub = await app.request("/v1/billing/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantA.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: customerA, planId: planA.id }),
    });
    expect(createSub.status).toBe(201);
    const subA = (await createSub.json()).subscription as { id: string };

    // B cannot list A's subscriptions...
    const bList = await (
      await app.request("/v1/billing/subscriptions", {
        headers: { Authorization: `Bearer ${tenantB.token}` },
      })
    ).json();
    expect(bList.subscriptions).toHaveLength(0);

    const bByCustomer = await (
      await app.request(`/v1/billing/subscriptions?customerId=${customerA}`, {
        headers: { Authorization: `Bearer ${tenantB.token}` },
      })
    ).json();
    expect(bByCustomer.subscriptions).toHaveLength(0);

    // ...nor read, modify, preview or cancel them by id.
    const bPatch = await app.request(`/v1/billing/subscriptions/${subA.id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tenantB.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: 9999 }),
    });
    expect(bPatch.status).toBe(404);

    const bPreview = await app.request(`/v1/billing/subscriptions/${subA.id}/preview-update`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantB.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: 9999 }),
    });
    expect(bPreview.status).toBe(404);

    const bDelete = await app.request(`/v1/billing/subscriptions/${subA.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tenantB.token}` },
    });
    expect(bDelete.status).toBe(404);

    // ...nor create subscriptions against A's customer or plan.
    const bCreate = await app.request("/v1/billing/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantB.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: customerA, planId: planB.id }),
    });
    expect(bCreate.status).toBe(404);

    const bCreateWithPlanA = await app.request("/v1/billing/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantB.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: customerA, planId: planA.id }),
    });
    expect(bCreateWithPlanA.status).toBe(404);

    // A's subscription is untouched.
    const aList = await (
      await app.request("/v1/billing/subscriptions", {
        headers: { Authorization: `Bearer ${tenantA.token}` },
      })
    ).json();
    expect(aList.subscriptions).toHaveLength(1);
    expect(aList.subscriptions[0].id).toBe(subA.id);
    expect(aList.subscriptions[0].quantity).toBe(1);
    expect(aList.subscriptions[0].status).toBe("active");

    // --- Analytics -----------------------------------------------------
    const aMetrics = await (
      await app.request("/v1/analytics/overview", {
        headers: { Authorization: `Bearer ${tenantA.token}` },
      })
    ).json();
    expect(aMetrics.metrics.mrrCents).toBe(4999);
    expect(aMetrics.metrics.activeSubscriptionsCount).toBe(1);

    const bMetrics = await (
      await app.request("/v1/analytics/overview", {
        headers: { Authorization: `Bearer ${tenantB.token}` },
      })
    ).json();
    expect(bMetrics.metrics.mrrCents).toBe(0);
    expect(bMetrics.metrics.activeSubscriptionsCount).toBe(0);
  });

  it("rejects storage writes that would take over another tenant's row", async () => {
    const tenantA = await registerTenant("iso_write_a");
    const tenantB = await registerTenant("iso_write_b");

    const planA = await createPlan(tenantA.token, "Owned Plan");

    // Tenant-scoped reads cannot see the row...
    expect(await adapter.getPlan(planA.id, tenantB.tenantId)).toBeNull();
    expect((await adapter.listPlans(tenantB.tenantId)).map((p) => p.id)).not.toContain(planA.id);

    // ...and a write with a different tenant is rejected outright.
    const stored = await adapter.getPlan(planA.id, tenantA.tenantId);
    if (!stored) throw new Error("expected tenant A's plan to exist");
    await expect(
      adapter.savePlan({ ...stored, name: "Hijacked" }, tenantB.tenantId)
    ).rejects.toThrow(/belongs to another tenant/);

    // Tenant A still owns the original row.
    expect((await adapter.getPlan(planA.id, tenantA.tenantId))?.name).toBe("Owned Plan");
  });

  it("only issues portal sessions for customers of the calling tenant", async () => {
    const tenantA = await registerTenant("iso_portal_a");
    const tenantB = await registerTenant("iso_portal_b");

    const customerA = `cus_portal_a_${Date.now()}`;
    await createCustomer(tenantA.tenantId, customerA, `portal_a_${Date.now()}@acme.sv`);

    const bSession = await app.request("/v1/billing/portal-session", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantB.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: customerA }),
    });
    expect(bSession.status).toBe(404);

    const aSession = await app.request("/v1/billing/portal-session", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantA.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: customerA }),
    });
    expect(aSession.status).toBe(200);
    const sessionData = await aSession.json();
    expect(sessionData.session.token).toBeDefined();
    expect(sessionData.session.url).toContain("https://billing.wompikit.dev/portal?token=");
  });

  describe("returnUrl validation", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("rejects javascript:, data: and http: return URLs", async () => {
      const tenant = await registerTenant("iso_return_url");
      const customerId = `cus_return_${Date.now()}`;
      await createCustomer(tenant.tenantId, customerId, `return_${Date.now()}@acme.sv`);

      for (const returnUrl of [
        "javascript:alert(document.cookie)//",
        "data:text/html,<script>alert(1)</script>",
        "http://myapp.com/billing",
      ]) {
        const res = await app.request("/v1/billing/portal-session", {
          method: "POST",
          headers: { Authorization: `Bearer ${tenant.token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ customerId, returnUrl }),
        });
        expect(res.status, `expected ${returnUrl} to be rejected`).toBe(400);
      }
    });

    it("enforces the host allowlist when PORTAL_RETURN_URL_ALLOWLIST is set", async () => {
      const tenant = await registerTenant("iso_return_allow");
      const customerId = `cus_allow_${Date.now()}`;
      await createCustomer(tenant.tenantId, customerId, `allow_${Date.now()}@acme.sv`);

      vi.stubEnv("PORTAL_RETURN_URL_ALLOWLIST", "app.wompikit.dev, billing.wompikit.dev");

      const allowed = await app.request("/v1/billing/portal-session", {
        method: "POST",
        headers: { Authorization: `Bearer ${tenant.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, returnUrl: "https://app.wompikit.dev/settings" }),
      });
      expect(allowed.status).toBe(200);

      const blocked = await app.request("/v1/billing/portal-session", {
        method: "POST",
        headers: { Authorization: `Bearer ${tenant.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, returnUrl: "https://evil.example/phish" }),
      });
      expect(blocked.status).toBe(400);
    });
  });
});

describe("PORTAL_SECRET fail-fast", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails fast when PORTAL_SECRET is missing instead of using a default", () => {
    vi.stubEnv("PORTAL_SECRET", "");
    expect(() => getPortalSecret()).toThrow(/PORTAL_SECRET is required/);
  });

  it("rejects a weak PORTAL_SECRET", () => {
    vi.stubEnv("PORTAL_SECRET", "short-secret");
    expect(() => getPortalSecret()).toThrow(/at least 32 characters/);
  });

  it("returns 500 (no token) when a portal session is requested without PORTAL_SECRET", async () => {
    const tenant = await registerTenant("iso_portal_secret");
    const customerId = `cus_secret_${Date.now()}`;
    await createCustomer(tenant.tenantId, customerId, `secret_${Date.now()}@acme.sv`);

    vi.stubEnv("PORTAL_SECRET", "");

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await app.request("/v1/billing/portal-session", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenant.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId }),
    });
    errorSpy.mockRestore();

    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.error).toBe("Internal Server Error");
    expect(JSON.stringify(data)).not.toContain("PORTAL_SECRET");
  });
});
