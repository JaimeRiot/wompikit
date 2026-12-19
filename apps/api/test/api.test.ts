import { generateWebhookSignature } from "@wompikit/webhooks";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/db/index.js";
import { wompiCredentials } from "../src/db/schema.js";
import { decryptSecret, isEncryptedValue } from "../src/utils/encryption.js";

describe("WompiKit Cloud API Integration Suite", () => {
  let authToken: string;
  let tenantId: string;
  let liveApiKey: string;
  const testEmail = `merchant_${Date.now()}@acme.sv`;
  const testPassword = "Password123!";

  it("responds to /health with healthy status", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("healthy");
    expect(body.service).toBe("wompikit-cloud-api");
  });

  describe("Authentication & Multi-Tenant Setup", () => {
    it("registers a new organization, tenant and user", async () => {
      const res = await app.request("/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
          name: "Alejandro Merchant",
          organizationName: "Acme El Salvador S.A.",
        }),
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.token).toBeDefined();
      expect(data.user.email).toBe(testEmail);
      expect(data.tenant.name).toBe("Acme El Salvador S.A.");

      authToken = data.token;
      tenantId = data.tenant.id;
    });

    it("rejects registration with existing email", async () => {
      const res = await app.request("/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: testEmail,
          password: "other-password",
          name: "Duplicate",
          organizationName: "Dup Corp",
        }),
      });

      expect(res.status).toBe(409);
    });

    it("logs in successfully with correct credentials", async () => {
      const res = await app.request("/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
        }),
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.token).toBeDefined();
    });

    it("fetches /v1/auth/me with Bearer token", async () => {
      const res = await app.request("/v1/auth/me", {
        headers: { Authorization: `Bearer ${authToken}` },
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.user.email).toBe(testEmail);
      expect(data.tenant.id).toBe(tenantId);
    });
  });

  describe("API Keys & Machine-to-Machine Access", () => {
    it("creates a live API key and authenticates using it", async () => {
      const res = await app.request("/v1/api-keys", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Backend Server Key",
          environment: "live",
        }),
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.apiKey.key).toMatch(/^wk_live_/);
      liveApiKey = data.apiKey.key;

      // Make authenticated request to /v1/auth/me using API Key
      const meRes = await app.request("/v1/auth/me", {
        headers: { Authorization: `Bearer ${liveApiKey}` },
      });

      expect(meRes.status).toBe(200);
      const meData = await meRes.json();
      expect(meData.tenant.id).toBe(tenantId);
    });

    it("rejects unauthorized requests with invalid API key", async () => {
      const res = await app.request("/v1/auth/me", {
        headers: { Authorization: "Bearer wk_live_invalid_key_999" },
      });

      expect(res.status).toBe(401);
    });
  });

  describe("Credentials Vault", () => {
    it("saves Wompi credentials and returns masked secrets", async () => {
      const res = await app.request("/v1/credentials", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          region: "sv",
          appId: "app_wompi_test_1",
          apiKey: "key_wompi_live_abcdef123456",
          secretKey: "sec_wompi_live_998877665544",
          environment: "sandbox",
        }),
      });

      expect(res.status).toBe(201);

      // List credentials
      const listRes = await app.request("/v1/credentials", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const listData = await listRes.json();
      expect(listData.success).toBe(true);
      expect(listData.credentials).toHaveLength(1);
      expect(listData.credentials[0].apiKeyMasked).toContain("...");
      expect(listData.credentials[0].secretKeyMasked).toContain("...");
    });

    it("stores apiKey/secretKey encrypted at rest (AES-256-GCM) and masks the decrypted values", async () => {
      const [row] = await db
        .select()
        .from(wompiCredentials)
        .where(eq(wompiCredentials.tenantId, tenantId));

      expect(row).toBeDefined();
      expect(row.apiKey).not.toBe("key_wompi_live_abcdef123456");
      expect(row.secretKey).not.toBe("sec_wompi_live_998877665544");
      expect(isEncryptedValue(row.apiKey)).toBe(true);
      expect(isEncryptedValue(row.secretKey)).toBe(true);
      expect(decryptSecret(row.apiKey)).toBe("key_wompi_live_abcdef123456");
      expect(decryptSecret(row.secretKey)).toBe("sec_wompi_live_998877665544");

      // The listing masks the decrypted credential (first 4 + last 4 chars).
      const listRes = await app.request("/v1/credentials", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const listData = await listRes.json();
      expect(listData.credentials[0].apiKeyMasked).toBe("key_...3456");
      expect(listData.credentials[0].secretKeyMasked).toBe("sec_...5544");
    });
  });

  describe("Billing Plans Lifecycle", () => {
    it("creates and lists billing plans", async () => {
      const res = await app.request("/v1/billing/plans", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Starter Plan",
          interval: "month",
          amount: 29.99,
          currency: "USD",
          pricingModel: "flat",
        }),
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.plan.name).toBe("Starter Plan");

      const listRes = await app.request("/v1/billing/plans", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const listData = await listRes.json();
      expect(listData.plans.length).toBeGreaterThanOrEqual(1);
    });

    it("does not expose paid SaaS plan tiers", async () => {
      const plansRes = await app.request("/v1/saas/plans");
      expect(plansRes.status).toBe(404);

      const upgradeRes = await app.request("/v1/saas/upgrade", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ targetPlanTier: "pro" }),
      });
      expect(upgradeRes.status).toBe(404);
    });
  });

  describe("Webhook Ingestion & HMAC Verification", () => {
    it("verifies webhook with valid signature and rejects tampered ones", async () => {
      const secret = "sec_wompi_live_998877665544"; // matched from credentials test
      const payload = JSON.stringify({
        Evento: "TransaccionExitosa",
        IdTransaccion: "tx_mock_12345",
        Monto: 50.0,
      });

      const validSig = generateWebhookSignature(payload, secret);

      // Ingest valid webhook
      const ingestRes = await app.request(`/v1/webhooks/ingest/${tenantId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          wompi_hash: validSig,
        },
        body: payload,
      });

      expect(ingestRes.status).toBe(200);
      const ingestData = await ingestRes.json();
      expect(ingestData.success).toBe(true);

      // Reject invalid signature
      const tamperedRes = await app.request(`/v1/webhooks/ingest/${tenantId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          wompi_hash: "bad-signature",
        },
        body: payload,
      });

      expect(tamperedRes.status).toBe(401);
    });
  });
});
