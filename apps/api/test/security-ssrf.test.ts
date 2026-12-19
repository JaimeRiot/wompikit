import { createServer } from "node:http";
import { generateWebhookSignature } from "@wompikit/webhooks";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/db/index.js";
import { webhookDeliveries, webhooksConfig } from "../src/db/schema.js";
import {
  assertSafeWebhookUrl,
  isPrivateAddress,
  UnsafeWebhookUrlError,
} from "../src/utils/url-safety.js";

const PASSWORD = "Password123!";
let counter = 0;

async function registerTenant(prefix: string): Promise<{ token: string; tenantId: string }> {
  counter += 1;
  const email = `${prefix}_${Date.now()}_${counter}@acme.sv`;
  const res = await app.request("/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      name: "Security Tester",
      organizationName: `${prefix} Corp`,
    }),
  });
  expect(res.status).toBe(201);
  const data = await res.json();
  return { token: data.token as string, tenantId: data.tenant.id as string };
}

async function saveCredentials(token: string, secretKey: string): Promise<void> {
  const res = await app.request("/v1/credentials", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      region: "sv",
      appId: "app_ssrf_test",
      apiKey: "key_ssrf_test_123456",
      secretKey,
      environment: "sandbox",
    }),
  });
  expect(res.status).toBe(201);
}

describe("SSRF protection for webhook fan-out", () => {
  it("rejects non-https schemes and private/loopback/link-local destinations", async () => {
    const { token } = await registerTenant("ssrf_reject");

    const blockedUrls = [
      "http://127.0.0.1:4700/hook",
      "https://127.0.0.1/hook",
      "http://169.254.169.254/latest/meta-data/",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.1/hook",
      "https://172.16.5.5/hook",
      "https://192.168.1.10/hook",
      "https://0.0.0.0/hook",
      "https://[::1]/hook",
      "https://[fc00::1]/hook",
      "https://[fe80::1]/hook",
      "https://[0:0:0:0:0:0:0:1]/hook",
      // Obfuscated loopback forms (WHATWG URL normalizes them first).
      "https://0177.0.0.1/hook",
      "https://2130706433/hook",
      "https://0x7f.0.0.1/hook",
      "https://127.1/hook",
      "https://[::ffff:127.0.0.1]/hook",
      "https://[::ffff:a00:1]/hook",
      "https://localhost/hook",
      "https://api.internal/hook",
      "file:///etc/passwd",
      "gopher://127.0.0.1:11211/_stats",
    ];

    for (const url of blockedUrls) {
      const res = await app.request("/v1/webhooks", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      expect(res.status, `expected ${url} to be rejected`).toBe(400);
      const data = await res.json();
      expect(data.success).toBe(false);
    }
  });

  it("accepts public https endpoints and enforces the global endpoint cap", async () => {
    const { token, tenantId } = await registerTenant("ssrf_accept");

    // Public IP literals: no DNS needed, so the test works offline. The cap is
    // 10 active endpoints per tenant (MAX_FANOUT_ENDPOINTS).
    for (let i = 1; i <= 10; i += 1) {
      const res = await app.request("/v1/webhooks", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ url: `https://93.184.216.34/hook-${i}` }),
      });
      expect(res.status, `endpoint ${i} should be accepted`).toBe(201);
    }

    const overCap = await app.request("/v1/webhooks", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://93.184.216.35/hook" }),
    });
    expect(overCap.status).toBe(403);

    const rows = await db
      .select()
      .from(webhooksConfig)
      .where(eq(webhooksConfig.tenantId, tenantId));
    expect(rows).toHaveLength(10);
  });

  it("validates DNS answers and rejects hostnames resolving to private ranges", async () => {
    const publicUrl = await assertSafeWebhookUrl("https://hooks.example.com/notify", async () => [
      "93.184.216.34",
    ]);
    expect(publicUrl.hostname).toBe("hooks.example.com");

    await expect(
      assertSafeWebhookUrl("https://hooks.example.com/notify", async () => ["10.1.2.3"])
    ).rejects.toThrow(UnsafeWebhookUrlError);

    // One private answer among several is enough to reject (DNS rebinding).
    await expect(
      assertSafeWebhookUrl("https://hooks.example.com/notify", async () => [
        "93.184.216.34",
        "127.0.0.1",
      ])
    ).rejects.toThrow(/private, loopback or link-local/);

    await expect(
      assertSafeWebhookUrl("https://unresolvable.example.com/notify", async () => {
        throw new Error("ENOTFOUND");
      })
    ).rejects.toThrow(UnsafeWebhookUrlError);

    expect(isPrivateAddress("169.254.169.254")).toBe(true);
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
  });

  describe("delivery-time protection", () => {
    let serverPort = 0;
    let receivedRequests = 0;
    const INTERNAL_BODY = "INTERNAL_SECRET=aws_key:AKIAEXAMPLE";

    // A local "internal service" the API must never reach nor exfiltrate.
    const server = createServer((_req, res) => {
      receivedRequests += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ secret: INTERNAL_BODY }));
    });

    afterAll(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    it("never fetches or stores the response of private endpoints registered out-of-band", async () => {
      await new Promise<void>((resolve) => {
        server.listen(0, "127.0.0.1", () => resolve());
      });
      const address = server.address();
      if (address && typeof address === "object") serverPort = address.port;

      const { token, tenantId } = await registerTenant("ssrf_exfil");
      const secret = "sec_wompi_ssrf_exfil_123456";
      await saveCredentials(token, secret);

      // Simulates legacy rows / a compromised DB: URLs that would be rejected
      // by the creation endpoint today.
      const now = new Date().toISOString();
      await db.insert(webhooksConfig).values([
        {
          id: `wh_ssrf_local_${Date.now()}`,
          tenantId,
          url: `http://127.0.0.1:${serverPort}/internal`,
          secret: "whsec_test_1",
          active: 1,
          eventsSubscribed: "*",
          createdAt: now,
        },
        {
          id: `wh_ssrf_imds_${Date.now()}`,
          tenantId,
          url: "https://169.254.169.254/latest/meta-data/",
          secret: "whsec_test_2",
          active: 1,
          eventsSubscribed: "*",
          createdAt: now,
        },
      ]);

      const payload = JSON.stringify({
        Evento: "TransaccionExitosa",
        IdTransaccion: "tx_ssrf_1",
        Monto: 10,
      });
      const ingest = await app.request(`/v1/webhooks/ingest/${tenantId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          wompi_hash: generateWebhookSignature(payload, secret),
        },
        body: payload,
      });
      expect(ingest.status).toBe(200);

      // The internal service was never contacted.
      expect(receivedRequests).toBe(0);

      const rows = await db
        .select()
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.tenantId, tenantId));
      expect(rows).toHaveLength(2);
      for (const row of rows) {
        expect(row.success).toBe(0);
        expect(row.statusCode).toBe(0);
        // Only a sanitized code is persisted, never remote content.
        expect(row.responseBody).toBe("blocked_unsafe_url");
        expect(row.responseBody).not.toContain("INTERNAL_SECRET");
      }

      // The deliveries API does not return responseBody at all (legacy rows
      // may contain captured remote content).
      const deliveriesRes = await app.request("/v1/webhooks/deliveries", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(deliveriesRes.status).toBe(200);
      const deliveriesData = await deliveriesRes.json();
      expect(deliveriesData.deliveries).toHaveLength(2);
      for (const delivery of deliveriesData.deliveries) {
        expect(delivery.responseBody).toBeUndefined();
      }
      expect(JSON.stringify(deliveriesData)).not.toContain("INTERNAL_SECRET");
    });
  });
});

describe("Webhook ingest request hardening", () => {
  it("rejects bodies over the 1 MB limit before any processing", async () => {
    const { token, tenantId } = await registerTenant("ingest_limit");
    const secret = "sec_wompi_ingest_limit_123456";
    await saveCredentials(token, secret);

    const oversized = "x".repeat(2 * 1024 * 1024);

    // Unknown tenant + oversized body: still 413 (limit runs first).
    const unknownTenant = await app.request("/v1/webhooks/ingest/org_does_not_exist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: oversized,
    });
    expect(unknownTenant.status).toBe(413);

    // Known tenant + oversized body.
    const knownTenant = await app.request(`/v1/webhooks/ingest/${tenantId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", wompi_hash: "irrelevant" },
      body: oversized,
    });
    expect(knownTenant.status).toBe(413);

    // The global limit also protects other routes.
    const otherRoute = await app.request("/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: oversized,
    });
    expect(otherRoute.status).toBe(413);
  });

  it("validates the tenant before consuming the body", async () => {
    const res = await app.request("/v1/webhooks/ingest/org_does_not_exist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Evento: "TransaccionExitosa" }),
    });
    expect(res.status).toBe(404);
  });
});
