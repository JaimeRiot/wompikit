import type { WompiRegion } from "@wompikit/types";
import { Hono } from "hono";
import { requireAuth } from "../middleware/auth.js";
import { getTenantWompiClient, wompiFailureResponse } from "../utils/wompi.js";

export const transactionsRouter = new Hono();
transactionsRouter.use("*", requireAuth);

transactionsRouter.get("/", async (c) => {
  const tenantId = c.get("tenantId");
  const region = (c.req.query("region") || "sv") as WompiRegion;
  const page = Number(c.req.query("page") || 1);
  const pageSize = Number(c.req.query("pageSize") || 20);

  try {
    const { client } = await getTenantWompiClient(tenantId, region);
    const transactions = await client.transactions.list({ page, pageSize });
    return c.json({ success: true, transactions });
  } catch (err: unknown) {
    return wompiFailureResponse(
      c,
      err,
      "[transactions] list failed",
      "Failed to fetch transactions. Verify that Wompi credentials are configured for this region."
    );
  }
});

transactionsRouter.get("/:id", async (c) => {
  const tenantId = c.get("tenantId");
  const id = c.req.param("id");
  const region = (c.req.query("region") || "sv") as WompiRegion;

  try {
    const { client } = await getTenantWompiClient(tenantId, region);
    const transaction = await client.transactions.get(id);
    return c.json({ success: true, transaction });
  } catch (err: unknown) {
    return wompiFailureResponse(
      c,
      err,
      "[transactions] get failed",
      "Failed to retrieve transaction. Verify that Wompi credentials are configured for this region."
    );
  }
});

transactionsRouter.get("/:id/receipt", async (c) => {
  const tenantId = c.get("tenantId");
  const id = c.req.param("id");
  const region = (c.req.query("region") || "sv") as WompiRegion;

  try {
    const { client } = await getTenantWompiClient(tenantId, region);
    const receipt = await client.receipts.get(id);
    return c.json({ success: true, receipt });
  } catch (err: unknown) {
    return wompiFailureResponse(
      c,
      err,
      "[transactions] receipt failed",
      "Failed to retrieve transaction receipt. Verify that Wompi credentials are configured for this region."
    );
  }
});
