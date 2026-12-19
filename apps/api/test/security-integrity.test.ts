import { generateWebhookSignature } from "@wompikit/webhooks";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { db, sqlite } from "../src/db/index.js";
import { webhookDeliveries, webhooksConfig, wompiCredentials } from "../src/db/schema.js";
import { decryptSecret, isEncryptedValue } from "../src/utils/encryption.js";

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
      name: "Integrity Tester",
      organizationName: `${prefix} Corp`,
    }),
  });
  expect(res.status).toBe(201);
  const data = await res.json();
  return { token: data.token as string, tenantId: data.tenant.id as string };
}

async function saveCredentials(
  token: string,
  secretKey: string,
  environment: "sandbox" | "production" = "sandbox"
): Promise<void> {
  const res = await app.request("/v1/credentials", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      region: "sv",
      appId: "app_integrity_test",
      apiKey: "key_integrity_test_123456",
      secretKey,
      environment,
    }),
  });
  expect([200, 201]).toContain(res.status);
}

describe("Wompi credential uniqueness", () => {
  it("declares UNIQUE(tenant_id, region) on the table", () => {
    const indexes = sqlite.prepare("PRAGMA index_list('wompi_credentials')").all() as Array<{
      name?: unknown;
      unique?: unknown;
    }>;

    const uniqueIndex = indexes.find(
      (index) => index.name === "wompi_credentials_tenant_region_unique"
    );
    expect(uniqueIndex, "unique index missing").toBeDefined();
    expect(Number(uniqueIndex?.unique)).toBe(1);
  });

  it("rejects a second row for the same tenant and region at the database level", async () => {
    const { tenantId } = await registerTenant("cred_unique");

    const row = {
      tenantId,
      region: "sv",
      appId: "app_dup",
      apiKey: "enc:test",
      secretKey: "enc:test",
      environment: "sandbox",
      isActive: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.insert(wompiCredentials).values({ id: "cred_dup_1", ...row });

    await expect(db.insert(wompiCredentials).values({ id: "cred_dup_2", ...row })).rejects.toThrow(
      /UNIQUE/i
    );
  });

  it("updates the existing row instead of duplicating it on repeated saves", async () => {
    const { token, tenantId } = await registerTenant("cred_upsert");

    const first = await app.request("/v1/credentials", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        region: "sv",
        appId: "app_first",
        apiKey: "key_first_1234567890",
        secretKey: "sec_first_1234567890",
        environment: "sandbox",
      }),
    });
    expect(first.status).toBe(201);

    const second = await app.request("/v1/credentials", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        region: "sv",
        appId: "app_second",
        apiKey: "key_second_1234567890",
        secretKey: "sec_second_1234567890",
        environment: "sandbox",
      }),
    });
    expect(second.status).toBe(200);
    expect((await second.json()).message).toContain("updated");

    const rows = await db
      .select()
      .from(wompiCredentials)
      .where(eq(wompiCredentials.tenantId, tenantId));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.appId).toBe("app_second");
    expect(decryptSecret(rows[0]?.secretKey as string)).toBe("sec_second_1234567890");
  });

  it("still updates (never duplicates) on a database without the unique index", async () => {
    const { token, tenantId } = await registerTenant("cred_legacy");

    // Simulates a database created before the constraint existed: the app
    // falls back to update-or-insert and warns about the pending migration.
    sqlite.exec("DROP INDEX wompi_credentials_tenant_region_unique");
    try {
      await saveCredentials(token, "sec_legacy_1234567890");
      await saveCredentials(token, "sec_legacy_updated_1234567890");

      const rows = await db
        .select()
        .from(wompiCredentials)
        .where(eq(wompiCredentials.tenantId, tenantId));

      expect(rows).toHaveLength(1);
      expect(decryptSecret(rows[0]?.secretKey as string)).toBe("sec_legacy_updated_1234567890");
    } finally {
      sqlite.exec(
        "CREATE UNIQUE INDEX wompi_credentials_tenant_region_unique ON wompi_credentials (tenant_id, region)"
      );
    }
  });
});

describe("Webhook secret exposure", () => {
  it("returns the secret only on creation and never from reads", async () => {
    const { token, tenantId } = await registerTenant("wh_secret_read");

    const create = await app.request("/v1/webhooks", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://93.184.216.34/hook" }),
    });
    expect(create.status).toBe(201);
    const created = await create.json();
    const secret = created.webhook.secret as string;
    expect(secret).toMatch(/^whsec_/);

    const list = await app.request("/v1/webhooks", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(list.status).toBe(200);
    const data = await list.json();

    expect(data.webhooks).toHaveLength(1);
    expect(data.webhooks[0].id).toBe(created.webhook.id);
    expect(data.webhooks[0].secret).toBeUndefined();
    expect(JSON.stringify(data)).not.toContain(secret);

    const [row] = await db
      .select()
      .from(webhooksConfig)
      .where(eq(webhooksConfig.tenantId, tenantId));
    expect(row).toBeDefined();
    expect(isEncryptedValue(row.secret)).toBe(true);
    expect(decryptSecret(row.secret)).toBe(secret);
  });
});

describe("Webhook fan-out", () => {
  it("delivers to every active endpoint up to the global cap", async () => {
    const { token, tenantId } = await registerTenant("fanout_limit");
    const secret = "sec_fanout_limit_1234567890";
    await saveCredentials(token, secret);

    // Two active endpoints registered out-of-band. Private URLs keep the test
    // offline: the deliveries are recorded as blocked by the SSRF gate.
    const now = new Date().toISOString();
    await db.insert(webhooksConfig).values([
      {
        id: `wh_fanout_a_${Date.now()}`,
        tenantId,
        url: "http://127.0.0.1:1/hook",
        secret: "whsec_fanout_a",
        active: 1,
        eventsSubscribed: "*",
        createdAt: now,
      },
      {
        id: `wh_fanout_b_${Date.now()}`,
        tenantId,
        url: "http://127.0.0.1:2/hook",
        secret: "whsec_fanout_b",
        active: 1,
        eventsSubscribed: "*",
        createdAt: new Date(Date.now() + 1).toISOString(),
      },
    ]);

    const payload = JSON.stringify({ Evento: "TransaccionExitosa", Monto: 10 });
    const ingest = await app.request(`/v1/webhooks/ingest/${tenantId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        wompi_hash: generateWebhookSignature(payload, secret),
      },
      body: payload,
    });
    expect(ingest.status).toBe(200);

    const deliveries = await db
      .select()
      .from(webhookDeliveries)
      .where(and(eq(webhookDeliveries.tenantId, tenantId)));
    expect(deliveries).toHaveLength(2);
    expect(deliveries.every((delivery) => delivery.responseBody === "blocked_unsafe_url")).toBe(
      true
    );
  });
});
