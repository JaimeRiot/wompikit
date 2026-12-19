import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { db } from "../db/index.js";
import { apiKeys, tenants } from "../db/schema.js";
import { type TokenPayload, hashApiKey, verifyJwt } from "../utils/auth.js";

declare module "hono" {
  interface ContextVariableMap {
    tenantId: string;
    user?: TokenPayload | undefined;
    apiKeyName?: string | undefined;
    apiKeyScopes?: string[] | undefined;
  }
}

/**
 * API key scopes are enforced, not decorative: `all` grants everything,
 * otherwise a key needs `read` for safe methods and `write` for mutations.
 */
export function apiKeyAllowsMethod(scopes: string[], method: string): boolean {
  const normalized = scopes.map((scope) => scope.trim().toLowerCase()).filter(Boolean);
  if (normalized.includes("all")) return true;
  const required = method === "GET" || method === "HEAD" ? "read" : "write";
  return normalized.includes(required);
}

export const requireAuth = createMiddleware(async (c, next) => {
  const authHeader = c.req.header("Authorization");
  const apiKeyHeader = c.req.header("x-api-key");

  let token: string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else if (apiKeyHeader) {
    token = apiKeyHeader.trim();
  }

  if (!token) {
    return c.json({ success: false, error: "Missing authentication token or API key" }, 401);
  }

  // 1. Check if token is an API key (wk_live_... or wk_test_...)
  if (token.startsWith("wk_live_") || token.startsWith("wk_test_")) {
    const keyHash = hashApiKey(token);
    const [keyRecord] = await db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.keyHash, keyHash))
      .limit(1);

    if (!keyRecord) {
      return c.json({ success: false, error: "Invalid API key" }, 401);
    }

    const scopes = (keyRecord.scopes || "all").split(",");
    if (!apiKeyAllowsMethod(scopes, c.req.method)) {
      return c.json(
        {
          success: false,
          error: `This API key does not have the required scope for ${c.req.method} requests`,
        },
        403
      );
    }

    // Verify tenant still exists
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, keyRecord.tenantId))
      .limit(1);

    if (!tenant) {
      return c.json({ success: false, error: "Tenant not found or inactive" }, 401);
    }

    c.set("tenantId", keyRecord.tenantId);
    c.set("apiKeyName", keyRecord.name);
    c.set("apiKeyScopes", scopes);

    // Update lastUsedAt asynchronously
    db.update(apiKeys)
      .set({ lastUsedAt: new Date().toISOString() })
      .where(eq(apiKeys.id, keyRecord.id))
      .catch(() => {});

    return next();
  }

  // 2. Otherwise verify JWT
  const payload = verifyJwt(token);
  if (!payload) {
    return c.json({ success: false, error: "Invalid or expired session token" }, 401);
  }

  c.set("tenantId", payload.tenantId);
  c.set("user", payload);

  return next();
});
