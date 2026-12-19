import type { WompiRegion } from "@wompikit/types";
import { verifyWebhookSignature } from "@wompikit/webhooks";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";
import { webhookDeliveries, webhooksConfig, wompiCredentials } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { requestBodyLimit } from "../middleware/request-limits.js";
import { decryptSecret, encryptSecret } from "../utils/encryption.js";
import { assertSafeWebhookUrl, UnsafeWebhookUrlError } from "../utils/url-safety.js";

export const webhooksRouter = new Hono();

// Bounds the fan-out so one ingest request cannot run for an unbounded time
// even if a tenant has many (or many slow) endpoints registered.
const MAX_FANOUT_ENDPOINTS = 10;
const DELIVERY_CONCURRENCY = 4;
const DELIVERY_TIMEOUT_MS = 5000;

type WebhookEndpoint = typeof webhooksConfig.$inferSelect;

/** Runs `task` over `items` with a bounded number of in-flight operations. */
async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>
): Promise<void> {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (;;) {
      const item = queue.shift();
      if (item === undefined) return;
      await task(item);
    }
  });
  await Promise.all(workers);
}

async function deliverWebhook(
  endpoint: WebhookEndpoint,
  rawBody: string,
  eventType: string,
  tenantId: string
): Promise<void> {
  const deliveryId = `del_${nanoid(16)}`;
  const startTime = Date.now();
  let statusCode = 0;
  let errorCode: string | null = null;

  try {
    // Re-validate immediately before the request: registered URLs may be stale
    // or their DNS may have been rebound to a private address after creation.
    await assertSafeWebhookUrl(endpoint.url);

    const resp = await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-wompikit-delivery": deliveryId,
        "x-wompikit-event": eventType,
      },
      body: rawBody,
      // Never follow redirects: a public URL could redirect to an internal one.
      redirect: "manual",
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    });
    statusCode = resp.status;

    // The response body is deliberately never read, stored nor returned.
    // Storing it would let a tenant register an endpoint that points at an
    // internal service and then read that service's response through
    // GET /v1/webhooks/deliveries (SSRF data exfiltration).
    await resp.body?.cancel().catch(() => {});
  } catch (err: unknown) {
    if (err instanceof UnsafeWebhookUrlError) {
      errorCode = "blocked_unsafe_url";
    } else if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      errorCode = "timeout";
    } else {
      errorCode = "delivery_failed";
    }
  }

  try {
    await db.insert(webhookDeliveries).values({
      id: deliveryId,
      tenantId,
      webhookId: endpoint.id,
      eventType,
      payload: rawBody,
      statusCode,
      // Only a sanitized code is persisted here, never remote content or a
      // raw error message (which could echo internal hostnames).
      responseBody: errorCode,
      durationMs: Date.now() - startTime,
      success: statusCode >= 200 && statusCode < 300 ? 1 : 0,
      createdAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error(`[webhooks] failed to persist delivery ${deliveryId}`, err);
  }
}

// --- Ingestion Endpoint (Public for Wompi callback) ---
// The body limit is applied here explicitly (in addition to the global one in
// app.ts) because this route is public and unauthenticated.

const ingestRegionSchema = z.enum(["sv", "gt", "pa"]);

/**
 * Resolves the credentials that may have signed an incoming webhook.
 *
 * The ingest URL carries no region and Wompi does not send one, so the
 * tenant's active credentials are ordered deterministically (the platform's
 * primary region first, then the rest) and every candidate is tried until one
 * verifies the HMAC. That way a webhook is only accepted with the secret of
 * the region that actually signed it, instead of a `LIMIT 1` row picked
 * arbitrarily among regions. `?region=<sv|gt|pa>` pins the region when the
 * operator configures the ingest URL and wants a strict match.
 */
async function loadWebhookCredentials(tenantId: string, requestedRegion?: WompiRegion) {
  const rows = await db
    .select()
    .from(wompiCredentials)
    .where(and(eq(wompiCredentials.tenantId, tenantId), eq(wompiCredentials.isActive, 1)))
    // Deterministic ordering: UNIQUE(tenant_id, region) means at most one row
    // per region, and the ordering keeps a legacy duplicate database stable.
    .orderBy(
      asc(wompiCredentials.region),
      desc(wompiCredentials.updatedAt),
      desc(wompiCredentials.id)
    );

  if (requestedRegion) {
    return rows.filter((row) => row.region === requestedRegion);
  }

  return [
    ...rows.filter((row) => row.region === "sv"),
    ...rows.filter((row) => row.region !== "sv"),
  ];
}

webhooksRouter.post("/ingest/:tenantId", requestBodyLimit(), async (c) => {
  const tenantId = c.req.param("tenantId");
  const signature = c.req.header("wompi_hash") || "";

  const regionParam = c.req.query("region");
  const parsedRegion = regionParam ? ingestRegionSchema.safeParse(regionParam) : undefined;
  if (parsedRegion && !parsedRegion.success) {
    return c.json({ success: false, error: "Unsupported region" }, 400);
  }

  // 1. Validate the tenant BEFORE consuming the body: unknown tenants must not
  //    be able to make the server buffer anything at all.
  const candidates = await loadWebhookCredentials(tenantId, parsedRegion?.data);

  if (candidates.length === 0) {
    return c.json({ success: false, error: "Tenant Wompi credentials not configured" }, 404);
  }

  // 2. The body is now bounded to MAX_BODY_BYTES by requestBodyLimit(). HMAC
  //    verification is computed over the raw bytes, so it is the earliest
  //    point where the full body can be read.
  const rawBody = await c.req.text();

  // Only the credential of the region whose secret produced `signature` can
  // validate it; trying each candidate is deterministic and never accepts a
  // payload signed with another region's secret.
  let verified = false;
  for (const cred of candidates) {
    try {
      verifyWebhookSignature({
        payload: rawBody,
        signature,
        secret: decryptSecret(cred.secretKey, `secretKey for credential ${cred.id}`),
      });
      verified = true;
      break;
    } catch (err: unknown) {
      // Not this region's secret (or a corrupted row): try the next one.
      if (err instanceof Error && /Malformed encrypted|Unable to decrypt/.test(err.message)) {
        console.error(`[webhooks] credential ${cred.id} could not be decrypted`, err);
      }
    }
  }

  if (!verified) {
    return c.json({ success: false, error: "Invalid webhook signature" }, 401);
  }

  let eventJson: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return c.json({ success: false, error: "Malformed JSON payload" }, 400);
    }
    eventJson = parsed as Record<string, unknown>;
  } catch {
    return c.json({ success: false, error: "Malformed JSON payload" }, 400);
  }

  const eventType = String(eventJson.Evento || eventJson.evento || "unknown");

  // Fan out to tenant-registered webhooks, bounded by the global hard cap.
  const endpoints = await db
    .select()
    .from(webhooksConfig)
    .where(and(eq(webhooksConfig.tenantId, tenantId), eq(webhooksConfig.active, 1)))
    // Deterministic selection when more endpoints exist than the cap allows,
    // so the same destinations are always the ones served.
    .orderBy(asc(webhooksConfig.createdAt), asc(webhooksConfig.id))
    .limit(MAX_FANOUT_ENDPOINTS);

  await runWithConcurrency(endpoints, DELIVERY_CONCURRENCY, (endpoint) =>
    deliverWebhook(endpoint, rawBody, eventType, tenantId)
  );

  return c.json({ success: true, message: "Webhook processed and forwarded" });
});

// --- Management Endpoints (Require Auth) ---
const createWebhookSchema = z.object({
  url: z.string().url("Must be a valid HTTP or HTTPS URL"),
  events: z.string().default("*"),
});

webhooksRouter.get("/", requireAuth, async (c) => {
  const tenantId = c.get("tenantId");
  // `secret` is deliberately not selected: it is the signing secret of the
  // destination and is only ever returned once, in the creation response.
  const endpoints = await db
    .select({
      id: webhooksConfig.id,
      tenantId: webhooksConfig.tenantId,
      url: webhooksConfig.url,
      active: webhooksConfig.active,
      eventsSubscribed: webhooksConfig.eventsSubscribed,
      createdAt: webhooksConfig.createdAt,
    })
    .from(webhooksConfig)
    .where(eq(webhooksConfig.tenantId, tenantId))
    .orderBy(asc(webhooksConfig.createdAt), asc(webhooksConfig.id));

  return c.json({ success: true, webhooks: endpoints });
});

webhooksRouter.post("/", requireAuth, async (c) => {
  const tenantId = c.get("tenantId");
  const body = await c.req.json().catch(() => ({}));
  const parsed = createWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { url, events } = parsed.data;

  // SSRF gate: only public https endpoints are accepted.
  try {
    await assertSafeWebhookUrl(url);
  } catch (err: unknown) {
    const message =
      err instanceof UnsafeWebhookUrlError ? err.message : "Webhook URL is not allowed";
    return c.json({ success: false, error: message }, 400);
  }

  // Apply the global endpoint cap (MAX_FANOUT_ENDPOINTS).
  const countRows = await db
    .select({ value: count() })
    .from(webhooksConfig)
    .where(and(eq(webhooksConfig.tenantId, tenantId), eq(webhooksConfig.active, 1)));
  const activeWebhooks = countRows[0]?.value ?? 0;

  if (activeWebhooks >= MAX_FANOUT_ENDPOINTS) {
    return c.json(
      {
        success: false,
        error: `Webhook limit reached (${MAX_FANOUT_ENDPOINTS} active endpoints). Remove an endpoint before registering another one.`,
      },
      403
    );
  }

  const id = `wh_${nanoid(16)}`;
  const secret = `whsec_${nanoid(32)}`;
  const now = new Date().toISOString();

  // Encrypted at rest with the same AES-256-GCM helper as the Wompi
  // credentials. The plaintext value is returned exactly once, here, so the
  // caller can store it; every later read only exposes non-sensitive fields.
  await db.insert(webhooksConfig).values({
    id,
    tenantId,
    url,
    secret: encryptSecret(secret),
    active: 1,
    eventsSubscribed: events,
    createdAt: now,
  });

  return c.json(
    {
      success: true,
      webhook: { id, url, secret, active: true, eventsSubscribed: events },
    },
    201
  );
});

webhooksRouter.delete("/:id", requireAuth, async (c) => {
  const tenantId = c.get("tenantId");
  const id = c.req.param("id");

  const deleted = await db
    .delete(webhooksConfig)
    .where(and(eq(webhooksConfig.id, id), eq(webhooksConfig.tenantId, tenantId)))
    .returning({ id: webhooksConfig.id });

  if (deleted.length === 0) {
    return c.json({ success: false, error: "Webhook destination not found" }, 404);
  }

  return c.json({ success: true, message: "Webhook destination removed" });
});

webhooksRouter.get("/deliveries", requireAuth, async (c) => {
  const tenantId = c.get("tenantId");
  // `responseBody` is intentionally not selected: even legacy rows may contain
  // content captured from a remote endpoint and must never be returned.
  const deliveries = await db
    .select({
      id: webhookDeliveries.id,
      tenantId: webhookDeliveries.tenantId,
      webhookId: webhookDeliveries.webhookId,
      eventType: webhookDeliveries.eventType,
      payload: webhookDeliveries.payload,
      statusCode: webhookDeliveries.statusCode,
      durationMs: webhookDeliveries.durationMs,
      success: webhookDeliveries.success,
      createdAt: webhookDeliveries.createdAt,
    })
    .from(webhookDeliveries)
    .where(eq(webhookDeliveries.tenantId, tenantId))
    .orderBy(desc(webhookDeliveries.createdAt))
    .limit(50);

  return c.json({ success: true, deliveries });
});
