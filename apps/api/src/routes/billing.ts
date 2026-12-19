import { SqliteAdapter, createBilling } from "@wompikit/billing";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { TenantScopedStorage } from "../billing/tenant-storage.js";
import { sqlite } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import { assertSafeReturnUrl, getPortalSecret } from "../utils/portal.js";

export const billingRouter = new Hono();
billingRouter.use("*", requireAuth);

// Single storage instance over the shared database. Every request gets a
// tenant-scoped view of it so no route can read or mutate another tenant's data.
const billingStorage = new SqliteAdapter(sqlite);

function billingContextFor(tenantId: string) {
  const storage = new TenantScopedStorage(billingStorage, tenantId);
  const engine = createBilling({
    storage,
    portalSecret: getPortalSecret(),
  });
  return { storage, engine };
}

/**
 * Maps billing engine failures to HTTP responses without leaking raw internal
 * messages: engine "not found" errors (including cross-tenant ids) become 404,
 * anything else becomes a generic 400. The real error is logged server-side.
 */
function billingErrorResponse(c: Context, err: unknown, genericMessage: string) {
  console.error("[billing]", err);
  if (err instanceof Error && /not found/i.test(err.message)) {
    return c.json({ success: false, error: "Resource not found" }, 404);
  }
  return c.json({ success: false, error: genericMessage }, 400);
}

const createPlanSchema = z.object({
  name: z.string().min(2),
  interval: z.enum(["day", "week", "month", "year"]),
  intervalCount: z.number().int().positive().default(1),
  amount: z.number().nonnegative(),
  currency: z.string().default("USD"),
  pricingModel: z.enum(["flat", "per_seat", "tiered", "usage"]).default("flat"),
  trialDays: z.number().int().nonnegative().optional(),
  tiers: z
    .array(
      z.object({
        upTo: z.number().nullable(),
        unitAmount: z.number(),
        flatAmount: z.number().optional(),
      })
    )
    .optional(),
  description: z.string().optional(),
});

const createSubSchema = z.object({
  customerId: z.string().min(1),
  planId: z.string().min(1),
  quantity: z.number().int().positive().default(1),
  trialDays: z.number().int().nonnegative().optional(),
});

const updateSubSchema = z.object({
  newPlanId: z.string().optional(),
  quantity: z.number().int().positive().optional(),
  prorate: z.boolean().default(true),
});

const portalSessionSchema = z.object({
  customerId: z.string().min(1),
  returnUrl: z.string().url().optional(),
});

billingRouter.get("/plans", async (c) => {
  const { engine } = billingContextFor(c.get("tenantId"));
  const plans = await engine.listPlans();
  return c.json({ success: true, plans });
});

billingRouter.post("/plans", async (c) => {
  const { engine } = billingContextFor(c.get("tenantId"));
  const body = await c.req.json().catch(() => ({}));
  const parsed = createPlanSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const plan = await engine.createPlan(parsed.data);
  return c.json({ success: true, plan }, 201);
});

billingRouter.get("/subscriptions", async (c) => {
  const { engine, storage } = billingContextFor(c.get("tenantId"));
  const customerId = c.req.query("customerId");
  if (customerId) {
    const subscriptions = await engine.listSubscriptionsByCustomer(customerId);
    return c.json({ success: true, subscriptions });
  }
  const subscriptions = await storage.listSubscriptions();
  return c.json({ success: true, subscriptions });
});

billingRouter.post("/subscriptions", async (c) => {
  const { engine } = billingContextFor(c.get("tenantId"));
  const body = await c.req.json().catch(() => ({}));
  const parsed = createSubSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  try {
    const result = await engine.createSubscription(parsed.data);
    return c.json({ success: true, ...result }, 201);
  } catch (err: unknown) {
    return billingErrorResponse(c, err, "Failed to create subscription");
  }
});

billingRouter.post("/subscriptions/:id/preview-update", async (c) => {
  const { engine } = billingContextFor(c.get("tenantId"));
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = updateSubSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  try {
    const preview = await engine.previewSubscriptionUpdate(id, parsed.data);
    return c.json({ success: true, preview });
  } catch (err: unknown) {
    return billingErrorResponse(c, err, "Failed to preview update");
  }
});

billingRouter.patch("/subscriptions/:id", async (c) => {
  const { engine } = billingContextFor(c.get("tenantId"));
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = updateSubSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  try {
    const result = await engine.updateSubscription(id, parsed.data);
    return c.json({ success: true, ...result });
  } catch (err: unknown) {
    return billingErrorResponse(c, err, "Failed to update subscription");
  }
});

billingRouter.delete("/subscriptions/:id", async (c) => {
  const { engine } = billingContextFor(c.get("tenantId"));
  const id = c.req.param("id");
  const atPeriodEnd = c.req.query("atPeriodEnd") === "true";

  try {
    const sub = await engine.cancelSubscription(id, { atPeriodEnd });
    return c.json({ success: true, subscription: sub });
  } catch (err: unknown) {
    return billingErrorResponse(c, err, "Failed to cancel subscription");
  }
});

billingRouter.post("/portal-session", async (c) => {
  const tenantId = c.get("tenantId");
  const { engine } = billingContextFor(tenantId);
  const body = await c.req.json().catch(() => ({}));
  const parsed = portalSessionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { customerId, returnUrl = "https://wompikit.cloud" } = parsed.data;

  // The portal session is signed for a customerId, so the customer must belong
  // to the calling tenant (otherwise tenant B could mint a portal session for
  // tenant A's customer).
  const customer = await engine.getCustomer(customerId);
  if (!customer) {
    return c.json({ success: false, error: "Customer not found" }, 404);
  }

  let safeReturnUrl: URL;
  try {
    safeReturnUrl = assertSafeReturnUrl(returnUrl);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid returnUrl";
    return c.json({ success: false, error: message }, 400);
  }

  const session = engine.createPortalSession(customerId, safeReturnUrl.toString());
  return c.json({ success: true, session });
});
