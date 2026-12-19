import { calculateRevenueMetrics, reconcileSettlement } from "@wompikit/analytics";
import { SqliteAdapter } from "@wompikit/billing";
import { Hono } from "hono";
import { z } from "zod";
import { sqlite } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";

export const analyticsRouter = new Hono();
analyticsRouter.use("*", requireAuth);

const storage = new SqliteAdapter(sqlite);

analyticsRouter.get("/overview", async (c) => {
  const tenantId = c.get("tenantId");
  // Tenant-scoped: revenue metrics must only aggregate this tenant's data.
  const [plans, subscriptions] = await Promise.all([
    storage.listPlans(tenantId),
    storage.listSubscriptions({ tenantId }),
  ]);

  const metrics = calculateRevenueMetrics({
    subscriptions,
    plans,
  });

  return c.json({
    success: true,
    metrics,
  });
});

const reconcileSchema = z.object({
  ledgerItems: z.array(
    z.object({
      id: z.string(),
      transactionId: z.string().optional(),
      authorizationCode: z.string().optional(),
      referenceNumber: z.string().optional(),
      amount: z.number(),
      amountCents: z.number(),
      currency: z.string().default("USD"),
      createdAt: z.string(),
    })
  ),
  settlementItems: z.array(
    z.object({
      id: z.string(),
      transactionId: z.string().optional(),
      authorizationCode: z.string().optional(),
      referenceNumber: z.string().optional(),
      amount: z.number(),
      amountCents: z.number(),
      feeAmountCents: z.number().optional(),
      netAmountCents: z.number().optional(),
      currency: z.string().default("USD"),
      settledAt: z.string(),
    })
  ),
  toleranceCents: z.number().optional(),
});

analyticsRouter.post("/reconcile", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = reconcileSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const result = reconcileSettlement(parsed.data);
  return c.json({ success: true, reconciliation: result });
});
