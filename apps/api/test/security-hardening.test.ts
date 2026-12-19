import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.js";

const PASSWORD = "Password123!";
let counter = 0;

async function registerTenant(
  prefix: string
): Promise<{ token: string; tenantId: string; email: string }> {
  counter += 1;
  const email = `${prefix}_${Date.now()}_${counter}@acme.sv`;
  const res = await app.request("/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      name: "Hardening Tester",
      organizationName: `${prefix} Corp`,
    }),
  });
  expect(res.status).toBe(201);
  const data = await res.json();
  return { token: data.token as string, tenantId: data.tenant.id as string, email };
}

describe("JWT algorithm pinning", () => {
  it("rejects tokens signed with HS384/HS512 or alg:none using the same secret", async () => {
    const { token, tenantId } = await registerTenant("jwt_alg");
    const secret = process.env.JWT_SECRET as string;

    const valid = await app.request("/v1/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(valid.status).toBe(200);

    const payload = { userId: "usr_forged", tenantId, email: "forged@acme.sv", role: "owner" };
    const hs384 = jwt.sign(payload, secret, { algorithm: "HS384" });
    const hs512 = jwt.sign(payload, secret, { algorithm: "HS512" });
    const algNone = `${Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url"
    )}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.`;

    for (const forged of [hs384, hs512, algNone]) {
      const res = await app.request("/v1/auth/me", {
        headers: { Authorization: `Bearer ${forged}` },
      });
      expect(res.status).toBe(401);
    }
  });
});

describe("Login rate limiting", () => {
  it("returns 429 after 10 failed attempts for the same IP + email", async () => {
    const { email } = await registerTenant("login_bruteforce");

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const res = await app.request("/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "wrong-password" }),
      });
      expect(res.status, `attempt ${attempt}`).toBe(401);
    }

    // Even the correct password is blocked while the bucket is exhausted.
    const blocked = await app.request("/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });

  it("ignores client-controlled proxy headers when building the bucket key", async () => {
    const { email } = await registerTenant("login_xff_spoof");

    // Each attempt claims a different client IP through headers a client can
    // set. Without a trusted proxy configured (TRUSTED_PROXY_HOPS unset) the
    // headers must be ignored, so all attempts land in the same bucket.
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const res = await app.request("/v1/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": `203.0.113.${attempt}`,
          "X-Real-IP": `198.51.100.${attempt}`,
        },
        body: JSON.stringify({ email, password: "wrong-password" }),
      });
      expect(res.status, `attempt ${attempt}`).toBe(401);
    }

    // An 11th attempt with yet another spoofed IP must be blocked, proving no
    // fresh bucket was created by rotating the header.
    const blocked = await app.request("/v1/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.250",
      },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    expect(blocked.status).toBe(429);
  });

  it("clears the failure bucket after a successful login", async () => {
    const { email } = await registerTenant("login_reset");

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await app.request("/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "wrong-password" }),
      });
    }

    const success = await app.request("/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    expect(success.status).toBe(200);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const res = await app.request("/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "wrong-password" }),
      });
      expect(res.status).toBe(401);
    }
  });
});

describe("API key scopes", () => {
  it("enforces read/write scopes on API keys", async () => {
    const { token } = await registerTenant("scopes");

    const readKeyRes = await app.request("/v1/api-keys", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Read Only Key", environment: "test", scopes: "read" }),
    });
    expect(readKeyRes.status).toBe(201);
    const readKey = (await readKeyRes.json()).apiKey.key as string;

    const readAllowed = await app.request("/v1/billing/plans", {
      headers: { Authorization: `Bearer ${readKey}` },
    });
    expect(readAllowed.status).toBe(200);

    const writeDenied = await app.request("/v1/billing/plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${readKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Denied Plan", interval: "month", amount: 10 }),
    });
    expect(writeDenied.status).toBe(403);

    const invalidScopes = await app.request("/v1/api-keys", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Bad Scopes Key", environment: "test", scopes: "admin" }),
    });
    expect(invalidScopes.status).toBe(400);

    const writeKeyRes = await app.request("/v1/api-keys", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Read Write Key", environment: "test", scopes: "read,write" }),
    });
    expect(writeKeyRes.status).toBe(201);
    const writeKey = (await writeKeyRes.json()).apiKey.key as string;

    const writeAllowed = await app.request("/v1/billing/plans", {
      method: "POST",
      headers: { Authorization: `Bearer ${writeKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Allowed Plan", interval: "month", amount: 10 }),
    });
    expect(writeAllowed.status).toBe(201);
  });
});

describe("Cross-tenant deletes return 404", () => {
  it("does not confirm the existence of another tenant's resources", async () => {
    const tenantA = await registerTenant("delete_a");
    const tenantB = await registerTenant("delete_b");

    // Credential
    const credRes = await app.request("/v1/credentials", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantA.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        region: "sv",
        appId: "app_delete_test",
        apiKey: "key_delete_test_123456",
        secretKey: "sec_delete_test_123456",
        environment: "sandbox",
      }),
    });
    expect(credRes.status).toBe(201);
    const credentialId = (await credRes.json()).id as string;

    const bDeleteCred = await app.request(`/v1/credentials/${credentialId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tenantB.token}` },
    });
    expect(bDeleteCred.status).toBe(404);

    const aDeleteCred = await app.request(`/v1/credentials/${credentialId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tenantA.token}` },
    });
    expect(aDeleteCred.status).toBe(200);

    // API key
    const keyRes = await app.request("/v1/api-keys", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantA.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A Key", environment: "test" }),
    });
    expect(keyRes.status).toBe(201);
    const keyId = (await keyRes.json()).apiKey.id as string;

    const bDeleteKey = await app.request(`/v1/api-keys/${keyId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tenantB.token}` },
    });
    expect(bDeleteKey.status).toBe(404);

    // Webhook destination (public IP literal, no DNS needed)
    const hookRes = await app.request("/v1/webhooks", {
      method: "POST",
      headers: { Authorization: `Bearer ${tenantA.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://93.184.216.34/hook" }),
    });
    expect(hookRes.status).toBe(201);
    const hookId = (await hookRes.json()).webhook.id as string;

    const bDeleteHook = await app.request(`/v1/webhooks/${hookId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tenantB.token}` },
    });
    expect(bDeleteHook.status).toBe(404);

    const aDeleteHook = await app.request(`/v1/webhooks/${hookId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tenantA.token}` },
    });
    expect(aDeleteHook.status).toBe(200);
  });
});

describe("Error responses do not leak internals", () => {
  it("returns a generic 404 for unknown billing resources", async () => {
    const { token } = await registerTenant("generic_errors");
    const secretCustomerId = "cus_do_not_leak_this_id";

    const res = await app.request("/v1/billing/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: secretCustomerId, planId: "plan_unknown" }),
    });

    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.error).toBe("Resource not found");
    expect(JSON.stringify(data)).not.toContain(secretCustomerId);
    expect(JSON.stringify(data)).not.toContain("not found:");
  });
});

describe("CORS allowlist", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("only reflects allowlisted origins", async () => {
    // No Origin header (server-to-server): no CORS header needed.
    const noOrigin = await app.request("/health");
    expect(noOrigin.headers.get("access-control-allow-origin")).toBeNull();

    // Local development origin is allowed by default.
    const localhost = await app.request("/health", {
      headers: { Origin: "http://localhost:3000" },
    });
    expect(localhost.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");

    // Arbitrary browser origin is not reflected.
    const evil = await app.request("/health", { headers: { Origin: "https://evil.example" } });
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();

    // Explicit allowlist replaces the localhost default.
    vi.stubEnv("CORS_ALLOWED_ORIGINS", "https://app.wompikit.dev");
    const allowed = await app.request("/health", {
      headers: { Origin: "https://app.wompikit.dev" },
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://app.wompikit.dev");

    const stillBlocked = await app.request("/health", {
      headers: { Origin: "http://localhost:3000" },
    });
    expect(stillBlocked.headers.get("access-control-allow-origin")).toBeNull();
  });
});
