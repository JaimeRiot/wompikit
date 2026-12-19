import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WompiWebhookPayload } from "@wompikit/types";
import { generateWebhookSignature } from "@wompikit/webhooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runDoctor } from "./commands/doctor.js";
import {
  DEFAULT_MAX_BODY_BYTES,
  startWebhookListener,
  validateWebhookPayload,
} from "./commands/listen.js";
import { runReplay } from "./commands/replay.js";
import { runTestWebhook } from "./commands/test-webhook.js";
import { program } from "./index.js";

describe("@wompikit/cli Test Suite", () => {
  it("exposes expected CLI commands and metadata", () => {
    expect(program.name()).toBe("wompikit");

    // The version must come from package.json, not from a hardcoded literal.
    const packageJson = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8")
    ) as { version: string };
    expect(program.version()).toBe(packageJson.version);

    const commands = program.commands.map((c) => c.name());
    // Project scaffolding lives in create-wompikit; the CLI must not expose a
    // second, incomplete generator.
    expect(commands).not.toContain("init");
    expect(commands).toContain("doctor");
    expect(commands).toContain("listen");
    expect(commands).toContain("test");
    expect(commands).toContain("replay");
    expect(commands).toContain("docs");
  });

  it("runDoctor reports detected credentials and connectivity", async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/connect/token") && init?.method === "POST") {
        return new Response(JSON.stringify({ access_token: "token_123", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, {
        status: 200,
        headers: { date: new Date().toUTCString() },
      });
    });

    const result = await runDoctor({
      fetchFn: mockFetch as unknown as typeof fetch,
      env: {
        WOMPI_CLIENT_ID: "mock_id",
        WOMPI_CLIENT_SECRET: "mock_secret",
        WOMPI_WEBHOOK_SECRET: "mock_wh_secret",
      },
    });

    expect(result.hasClientId).toBe(true);
    expect(result.hasClientSecret).toBe(true);
    expect(result.hasWebhookSecret).toBe(true);
    expect(result.credentialsValid).toBe(true);
    expect(result.authEndpointReachable).toBe(true);
    expect(result.apiEndpointReachable).toBe(true);
    expect(result.clockDriftSeconds).toBeLessThan(5);
  });

  it("runDoctor rejects credentials that OAuth refuses", async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/connect/token") && init?.method === "POST") {
        return new Response(JSON.stringify({ error: "invalid_client" }), { status: 401 });
      }
      return new Response(null, {
        status: 200,
        headers: { date: new Date().toUTCString() },
      });
    });

    const result = await runDoctor({
      fetchFn: mockFetch as unknown as typeof fetch,
      env: {
        WOMPI_CLIENT_ID: "wrong_id",
        WOMPI_CLIENT_SECRET: "wrong_secret",
        WOMPI_WEBHOOK_SECRET: "mock_wh_secret",
      },
    });

    expect(result.hasClientId).toBe(true);
    expect(result.hasClientSecret).toBe(true);
    expect(result.credentialsValid).toBe(false);
  });

  it("runDoctor reads credentials from a .env file in the working directory", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), "wompikit-doctor-"));
    try {
      writeFileSync(
        join(tempDir, ".env"),
        'WOMPI_CLIENT_ID="file_id"\nWOMPI_CLIENT_SECRET="file_secret"\nWOMPI_WEBHOOK_SECRET="file_wh"\n',
        "utf8"
      );

      const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/connect/token") && init?.method === "POST") {
          return new Response(JSON.stringify({ access_token: "token_123", expires_in: 3600 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(null, {
          status: 200,
          headers: { date: new Date().toUTCString() },
        });
      });

      const result = await runDoctor({
        cwd: tempDir,
        fetchFn: mockFetch as unknown as typeof fetch,
        env: undefined,
      });

      expect(result.hasClientId).toBe(true);
      expect(result.hasClientSecret).toBe(true);
      expect(result.hasWebhookSecret).toBe(true);
      expect(result.credentialsValid).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("runTestWebhook sends a cryptographically signed payload", async () => {
    let capturedHeaders: Headers | null = null;
    let capturedBody: string | null = null;

    const mockFetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers);
      capturedBody = init?.body as string;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const success = await runTestWebhook({
      target: "http://localhost:3000/api/webhooks",
      secret: "custom_wh_secret",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(success).toBe(true);
    expect(capturedHeaders).not.toBeNull();
    const headers = capturedHeaders as unknown as Headers;
    expect(headers.get("wompi_hash")).toBeTruthy();

    const bodyString = capturedBody as unknown as string;
    const parsed = JSON.parse(bodyString);
    expect(parsed.IdTransaccion).toMatch(/^tx_sim_/);
    expect(parsed.ResultadoTransaccion).toBe("ExitosaAprobada");
    // Amounts travel in USD (the same convention as the real Wompi webhook).
    expect(parsed.Monto).toBe(39.99);
  });

  it("runReplay sends simulated amounts in USD", async () => {
    let capturedBody: string | null = null;

    const mockFetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedBody = init?.body as string;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const success = await runReplay("tx_replay_1", {
      target: "http://localhost:3000/api/webhooks",
      secret: "custom_wh_secret",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(success).toBe(true);
    const parsed = JSON.parse(capturedBody as unknown as string);
    expect(parsed.Monto).toBe(50.0);
  });

  it("runTestWebhook fails clearly when no secret is configured", async () => {
    vi.stubEnv("WOMPI_WEBHOOK_SECRET", "");
    const tempDir = mkdtempSync(join(tmpdir(), "wompikit-test-webhook-"));
    const mockFetch = vi.fn();

    try {
      const success = await runTestWebhook({
        target: "http://localhost:3000/api/webhooks",
        fetchFn: mockFetch as unknown as typeof fetch,
        cwd: tempDir,
      });

      expect(success).toBe(false);
      expect(mockFetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("runTestWebhook reads the webhook secret from a .env file", async () => {
    vi.stubEnv("WOMPI_WEBHOOK_SECRET", "");
    const tempDir = mkdtempSync(join(tmpdir(), "wompikit-test-webhook-"));
    let capturedHeaders: Headers | null = null;
    let capturedBody: string | null = null;
    const mockFetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers);
      capturedBody = init?.body as string;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    try {
      writeFileSync(join(tempDir, ".env"), 'WOMPI_WEBHOOK_SECRET="secret_from_file"\n', "utf8");

      const success = await runTestWebhook({
        target: "http://localhost:3000/api/webhooks",
        fetchFn: mockFetch as unknown as typeof fetch,
        cwd: tempDir,
      });

      expect(success).toBe(true);
      const headers = capturedHeaders as unknown as Headers;
      expect(headers.get("wompi_hash")).toBe(
        generateWebhookSignature(capturedBody as unknown as string, "secret_from_file")
      );
    } finally {
      vi.unstubAllEnvs();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("runReplay fails clearly when no secret is configured", async () => {
    vi.stubEnv("WOMPI_WEBHOOK_SECRET", "");
    const tempDir = mkdtempSync(join(tmpdir(), "wompikit-replay-"));
    const mockFetch = vi.fn();

    try {
      const success = await runReplay("tx_replay_1", {
        target: "http://localhost:3000/api/webhooks",
        fetchFn: mockFetch as unknown as typeof fetch,
        cwd: tempDir,
      });

      expect(success).toBe(false);
      expect(mockFetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe("@wompikit/cli listen signature enforcement", () => {
  const secret = "listen_test_secret";

  const samplePayload: WompiWebhookPayload = {
    IdCuenta: "acc_listen_test",
    FechaTransaccion: new Date().toISOString(),
    Monto: 2.5, // USD, as sent by the real Wompi webhook
    ModuloUtilizado: "EnlacePago",
    FormaPagoUtilizada: "PagoNormal",
    IdTransaccion: "tx_listen_test_1",
    ResultadoTransaccion: "ExitosaAprobada",
    CodigoAutorizacion: "AUTH_LISTEN_TEST",
    IdIntentoPago: "int_listen_test_1",
    Cantidad: 1,
    EsProductiva: false,
    Aplicativo: { Id: "app_listen_test", Nombre: "Listen Test", Url: "https://example.com" },
    EnlacePago: null,
    cliente: { Nombre: "Listen Tester", Email: "listen@example.com" },
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function withListener(
    options: { secret?: string | undefined },
    fn: (baseUrl: string, logs: string[]) => Promise<void>
  ): Promise<void> {
    const logs: string[] = [];
    const logSpy = vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logs.push(args.join(" "));
    });

    const server = startWebhookListener({ port: 0, ...options });
    try {
      await once(server, "listening");
      const { port } = server.address() as AddressInfo;
      await fn(`http://127.0.0.1:${port}`, logs);
    } finally {
      logSpy.mockRestore();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  }

  it("rejects an unsigned POST with 400 when a secret is configured", async () => {
    await withListener({ secret }, async (baseUrl) => {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(samplePayload),
      });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Missing wompi_hash signature" });
    });
  });

  it("accepts a correctly signed POST with 200 and shows the amount in USD", async () => {
    const rawBody = JSON.stringify(samplePayload);
    const signature = generateWebhookSignature(rawBody, secret);

    await withListener({ secret }, async (baseUrl, logs) => {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", wompi_hash: signature },
        body: rawBody,
      });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ received: true, event: "transaction.approved" });
      expect(logs.some((line) => line.includes("$2.50"))).toBe(true);
      expect(logs.some((line) => line.includes("$0.03"))).toBe(false);
    });
  });

  it("stays permissive (200) without a configured secret", async () => {
    vi.stubEnv("WOMPI_WEBHOOK_SECRET", "");

    await withListener({}, async (baseUrl, logs) => {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(samplePayload),
      });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ received: true, event: "transaction.approved" });
      expect(logs.some((line) => line.includes("modo desarrollo"))).toBe(true);
    });
  });

  it("binds the listener to loopback only (never the whole LAN)", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const server = startWebhookListener({ port: 0, secret });

    try {
      await once(server, "listening");
      const address = server.address() as AddressInfo;
      expect(address.address).toBe("127.0.0.1");
    } finally {
      logSpy.mockRestore();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("accepts a signed payload without Monto instead of crashing", async () => {
    const { Monto: _omitted, ...payloadWithoutMonto } = samplePayload;
    const rawBody = JSON.stringify(payloadWithoutMonto);
    const signature = generateWebhookSignature(rawBody, secret);

    await withListener({ secret }, async (baseUrl, logs) => {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", wompi_hash: signature },
        body: rawBody,
      });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ received: true, event: "transaction.approved" });
      // Match the value alone: ANSI color codes may wrap "no informado".
      expect(logs.some((line) => line.includes("no informado"))).toBe(true);
    });
  });

  it("rejects a payload whose Monto is not a number with 400 and stays alive", async () => {
    const badPayload = { ...samplePayload, Monto: "3999" };
    const badBody = JSON.stringify(badPayload);
    const badSignature = generateWebhookSignature(badBody, secret);

    await withListener({ secret }, async (baseUrl) => {
      const badRes = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", wompi_hash: badSignature },
        body: badBody,
      });

      expect(badRes.status).toBe(400);
      const badJson = (await badRes.json()) as { error: string; details: { field: string }[] };
      expect(badJson.error).toBe("Invalid webhook payload");
      expect(badJson.details.some((issue) => issue.field === "Monto")).toBe(true);

      // The server must keep serving requests after the invalid payload.
      const rawBody = JSON.stringify(samplePayload);
      const signature = generateWebhookSignature(rawBody, secret);
      const okRes = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", wompi_hash: signature },
        body: rawBody,
      });

      expect(okRes.status).toBe(200);
      await expect(okRes.json()).resolves.toEqual({
        received: true,
        event: "transaction.approved",
      });
    });
  });

  it("rejects an empty object payload with 400 instead of crashing", async () => {
    const emptyBody = JSON.stringify({});
    const signature = generateWebhookSignature(emptyBody, secret);

    await withListener({ secret }, async (baseUrl) => {
      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", wompi_hash: signature },
        body: emptyBody,
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as { error: string; details: { field: string }[] };
      expect(json.error).toBe("Invalid webhook payload");
      expect(json.details.length).toBeGreaterThan(0);
    });
  });

  it("rejects bodies above the size limit with 413", async () => {
    vi.stubEnv("WOMPI_WEBHOOK_SECRET", "");

    await withListener({}, async (baseUrl) => {
      const hugeBody = JSON.stringify({
        ...samplePayload,
        padding: "x".repeat(DEFAULT_MAX_BODY_BYTES + 1024),
      });

      const res = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: hugeBody,
      });

      expect(res.status).toBe(413);
      const json = (await res.json()) as { error: string };
      expect(json.error).toContain("Payload too large");
    });
  });

  it("validateWebhookPayload tolerates incomplete payloads without throwing", () => {
    expect(validateWebhookPayload({})).toHaveLength(4);
    expect(validateWebhookPayload({ Monto: "not-a-number" }).some((i) => i.field === "Monto")).toBe(
      true
    );
    expect(
      validateWebhookPayload({ ...samplePayload, FechaTransaccion: "ayer" }).some(
        (i) => i.field === "FechaTransaccion"
      )
    ).toBe(true);
    // A payload without Monto is structurally acceptable.
    const { Monto: _omitted, ...withoutMonto } = samplePayload;
    expect(validateWebhookPayload(withoutMonto)).toEqual([]);
    expect(validateWebhookPayload(null)).toHaveLength(1);
    expect(validateWebhookPayload("nope")).toHaveLength(1);
  });
});
