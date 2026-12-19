import { WompiClient } from "@wompikit/core";
import type { WompiRegion } from "@wompikit/types";
import { and, desc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { db } from "../db/index.js";
import { wompiCredentials } from "../db/schema.js";
import { decryptSecret } from "./encryption.js";

export async function getTenantWompiClient(
  tenantId: string,
  region: WompiRegion = "sv"
): Promise<{ client: WompiClient; credentials: typeof wompiCredentials.$inferSelect }> {
  const [creds] = await db
    .select()
    .from(wompiCredentials)
    .where(
      and(
        eq(wompiCredentials.tenantId, tenantId),
        eq(wompiCredentials.region, region),
        eq(wompiCredentials.isActive, 1)
      )
    )
    // Deterministic selection: UNIQUE(tenant_id, region) means at most one row
    // matches today, and the ordering keeps a legacy duplicate database from
    // picking an arbitrary credential on every request.
    .orderBy(desc(wompiCredentials.updatedAt), desc(wompiCredentials.id))
    .limit(1);

  if (!creds) {
    throw new Error(
      `No active Wompi credentials found for region "${region.toUpperCase()}". Please configure your credentials in the dashboard first.`
    );
  }

  const apiKey = decryptSecret(creds.apiKey, `apiKey for credential ${creds.id}`);
  const secretKey = decryptSecret(creds.secretKey, `secretKey for credential ${creds.id}`);

  const client = new WompiClient({
    clientId: creds.appId,
    clientSecret: apiKey,
    region,
  });

  return { client, credentials: { ...creds, apiKey, secretKey } };
}

/**
 * Shared error mapping for routes that call Wompi through
 * {@link getTenantWompiClient}: everything keeps the route's generic message
 * so upstream internals are never reflected to the client.
 */
export function wompiFailureResponse(
  c: Context,
  err: unknown,
  label: string,
  fallbackMessage: string
) {
  console.error(label, err);
  return c.json({ success: false, error: fallbackMessage }, 400);
}
