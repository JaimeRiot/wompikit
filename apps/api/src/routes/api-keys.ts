import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";
import { apiKeys } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { generateApiKey } from "../utils/auth.js";

export const apiKeysRouter = new Hono();
apiKeysRouter.use("*", requireAuth);

const ALLOWED_SCOPES = ["all", "read", "write"];

const createKeySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  environment: z.enum(["live", "test"]).default("live"),
  // Scopes are enforced in middleware/auth.ts: `read` for GET/HEAD, `write`
  // for mutations, `all` for both.
  scopes: z
    .string()
    .default("all")
    .refine(
      (value) =>
        value
          .split(",")
          .map((scope) => scope.trim().toLowerCase())
          .every((scope) => ALLOWED_SCOPES.includes(scope)),
      "scopes must be a comma-separated list of: all, read, write"
    ),
});

apiKeysRouter.get("/", async (c) => {
  const tenantId = c.get("tenantId");
  const keys = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      scopes: apiKeys.scopes,
      lastUsedAt: apiKeys.lastUsedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.tenantId, tenantId));

  return c.json({ success: true, apiKeys: keys });
});

apiKeysRouter.post("/", async (c) => {
  const tenantId = c.get("tenantId");
  const body = await c.req.json().catch(() => ({}));
  const parsed = createKeySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { name, environment, scopes } = parsed.data;
  const normalizedScopes = scopes
    .split(",")
    .map((scope) => scope.trim().toLowerCase())
    .join(",");
  const { rawKey, prefix, hash } = generateApiKey(environment);

  const id = `key_${nanoid(16)}`;
  const now = new Date().toISOString();

  await db.insert(apiKeys).values({
    id,
    tenantId,
    name,
    keyPrefix: prefix,
    keyHash: hash,
    scopes: normalizedScopes,
    createdAt: now,
  });

  return c.json(
    {
      success: true,
      message:
        "API Key created successfully. Make sure to copy it now; you won't be able to see it again!",
      apiKey: {
        id,
        name,
        key: rawKey,
        keyPrefix: prefix,
        scopes: normalizedScopes,
        createdAt: now,
      },
    },
    201
  );
});

apiKeysRouter.delete("/:id", async (c) => {
  const tenantId = c.get("tenantId");
  const id = c.req.param("id");

  const deleted = await db
    .delete(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.tenantId, tenantId)))
    .returning({ id: apiKeys.id });

  if (deleted.length === 0) {
    return c.json({ success: false, error: "API key not found" }, 404);
  }

  return c.json({ success: true, message: "API key revoked successfully" });
});
