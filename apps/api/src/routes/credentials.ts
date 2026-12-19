import { WompiClient } from "@wompikit/core";
import type { WompiRegion } from "@wompikit/types";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";
import { wompiCredentials } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { decryptSecret, encryptSecret } from "../utils/encryption.js";

export const credentialsRouter = new Hono();
credentialsRouter.use("*", requireAuth);

const saveCredentialsSchema = z.object({
  region: z.enum(["sv", "gt", "pa"]).default("sv"),
  appId: z.string().min(1, "appId is required"),
  apiKey: z.string().min(1, "apiKey is required"),
  secretKey: z.string().min(1, "secretKey is required"),
  environment: z.enum(["sandbox", "production"]).default("sandbox"),
});

function maskKey(key: string): string {
  if (key.length <= 8) return "****";
  return `${key.substring(0, 4)}...${key.substring(key.length - 4)}`;
}

interface CredentialRowInput {
  id: string;
  tenantId: string;
  region: string;
  appId: string;
  apiKey: string;
  secretKey: string;
  environment: string;
  now: string;
}

/** SQLite reports this when an ON CONFLICT target has no matching unique index. */
function isMissingUniqueConstraintError(err: unknown): boolean {
  return err instanceof Error && /ON CONFLICT clause does not match/.test(err.message);
}

/**
 * Creates or replaces the credential row for (tenantId, region) and reports
 * whether a row was created.
 *
 * The primary path is a single-statement upsert, which is atomic: two
 * concurrent POSTs can no longer both insert an "existing row not found"
 * credential (the old check-then-insert race). It relies on
 * UNIQUE(tenant_id, region) — see db/schema.ts and
 * migrations/0001_wompi_credentials_unique_tenant_region.sql.
 */
async function upsertCredentialRow(input: CredentialRowInput): Promise<{
  id: string;
  created: boolean;
}> {
  const { id, tenantId, region, appId, apiKey, secretKey, environment, now } = input;

  try {
    // `returning` echoes the surviving row: our own id means we inserted,
    // any other id means the existing row was updated.
    const [row] = await db
      .insert(wompiCredentials)
      .values({
        id,
        tenantId,
        region,
        appId,
        apiKey,
        secretKey,
        environment,
        isActive: 1,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [wompiCredentials.tenantId, wompiCredentials.region],
        set: { appId, apiKey, secretKey, environment, isActive: 1, updatedAt: now },
      })
      .returning({ id: wompiCredentials.id });

    return { id: row?.id ?? id, created: row?.id === id };
  } catch (err: unknown) {
    if (!isMissingUniqueConstraintError(err)) throw err;

    // Transitional path for databases that predate the unique index: update
    // first (atomic at row level) and only insert when nothing matched. The
    // operator must run the migration below to restore the full guarantee.
    console.warn(
      "[credentials] wompi_credentials is missing UNIQUE(tenant_id, region); " +
        "run apps/api/migrations/0001_wompi_credentials_unique_tenant_region.sql. " +
        "Falling back to a non-atomic update-or-insert."
    );

    const [updated] = await db
      .update(wompiCredentials)
      .set({ appId, apiKey, secretKey, environment, isActive: 1, updatedAt: now })
      .where(and(eq(wompiCredentials.tenantId, tenantId), eq(wompiCredentials.region, region)))
      .returning({ id: wompiCredentials.id });

    if (updated) return { id: updated.id, created: false };

    await db.insert(wompiCredentials).values({
      id,
      tenantId,
      region,
      appId,
      apiKey,
      secretKey,
      environment,
      isActive: 1,
      createdAt: now,
      updatedAt: now,
    });
    return { id, created: true };
  }
}

credentialsRouter.get("/", async (c) => {
  const tenantId = c.get("tenantId");
  const list = await db
    .select()
    .from(wompiCredentials)
    .where(eq(wompiCredentials.tenantId, tenantId));

  const safeList = list.map((item) => ({
    id: item.id,
    region: item.region,
    appId: item.appId,
    apiKeyMasked: maskKey(decryptSecret(item.apiKey, `apiKey for credential ${item.id}`)),
    secretKeyMasked: maskKey(decryptSecret(item.secretKey, `secretKey for credential ${item.id}`)),
    environment: item.environment,
    isActive: Boolean(item.isActive),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));

  return c.json({ success: true, credentials: safeList });
});

credentialsRouter.post("/", async (c) => {
  const tenantId = c.get("tenantId");
  const body = await c.req.json().catch(() => ({}));
  const parsed = saveCredentialsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { region, appId, apiKey, secretKey, environment } = parsed.data;
  const now = new Date().toISOString();

  // Credentials are encrypted at rest with AES-256-GCM (random nonce per record).
  const encryptedApiKey = encryptSecret(apiKey);
  const encryptedSecretKey = encryptSecret(secretKey);

  const { id, created } = await upsertCredentialRow({
    id: `cred_${nanoid(16)}`,
    tenantId,
    region,
    appId,
    apiKey: encryptedApiKey,
    secretKey: encryptedSecretKey,
    environment,
    now,
  });

  return c.json(
    {
      success: true,
      message: created ? "Credentials saved successfully" : "Credentials updated successfully",
      id,
      region,
    },
    created ? 201 : 200
  );
});

credentialsRouter.post("/test", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = saveCredentialsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { region, appId, apiKey, secretKey } = parsed.data;

  try {
    const client = new WompiClient({
      clientId: appId,
      clientSecret: apiKey,
      region: region as WompiRegion,
    });

    // Test token retrieval
    const token = await client.authManager.getAccessToken();
    return c.json({
      success: true,
      message: `Connection to Wompi (${region.toUpperCase()}) verified successfully!`,
      hasValidToken: Boolean(token),
    });
  } catch (err: unknown) {
    // Log the real cause server-side; never reflect raw upstream errors.
    console.error("[credentials] Wompi connection test failed", err);
    return c.json(
      {
        success: false,
        error: "Could not authenticate with Wompi. Verify the credentials and region.",
      },
      400
    );
  }
});

credentialsRouter.delete("/:id", async (c) => {
  const tenantId = c.get("tenantId");
  const id = c.req.param("id");

  const deleted = await db
    .delete(wompiCredentials)
    .where(and(eq(wompiCredentials.id, id), eq(wompiCredentials.tenantId, tenantId)))
    .returning({ id: wompiCredentials.id });

  if (deleted.length === 0) {
    return c.json({ success: false, error: "Credentials not found" }, 404);
  }

  return c.json({ success: true, message: "Credentials deleted" });
});
