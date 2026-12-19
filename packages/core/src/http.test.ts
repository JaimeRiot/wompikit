import { describe, expect, it, vi } from "vitest";
import type { AuthManager } from "./auth.js";
import { WompiError } from "./errors.js";
import { HttpClient } from "./http.js";

describe("HttpClient", () => {
  const createMockAuthManager = (token = "mock_token") =>
    ({
      getAccessToken: vi.fn().mockResolvedValue(token),
      invalidateToken: vi.fn(),
    }) as unknown as AuthManager;

  it("injects Idempotency-Key header on POST requests automatically", async () => {
    let capturedReq: Request | null = null;
    const mockFetch = vi.fn().mockImplementation(async (req: Request) => {
      capturedReq = req;
      return new Response(JSON.stringify({ id: "123" }), { status: 200 });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await http.request("POST", "/test", { body: { foo: "bar" } });

    const req = capturedReq as unknown as Request;
    expect(req).toBeDefined();
    const idempotencyKey = req.headers.get("Idempotency-Key");
    expect(idempotencyKey).toBeTruthy();
    expect(idempotencyKey).toMatch(/^wompi_/);
    expect(req.headers.get("Authorization")).toBe("Bearer mock_token");
  });

  it("retries on 500 server error up to maxAttempts and recovers on eventual success", async () => {
    let attempts = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      attempts++;
      if (attempts < 3) {
        return new Response("Internal Server Error", { status: 500 });
      }
      return new Response(JSON.stringify({ recovered: true }), { status: 200 });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      retry: { baseMs: 10, maxMs: 50, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const result = await http.request<{ recovered: boolean }>("GET", "/unstable");
    expect(result.recovered).toBe(true);
    expect(attempts).toBe(3);
  });

  it("does not retry on client 400 Bad Request error", async () => {
    let attempts = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      attempts++;
      return new Response(JSON.stringify({ error: "Invalid payload" }), {
        status: 400,
      });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      retry: { baseMs: 10, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(http.request("POST", "/bad-request", { body: {} })).rejects.toThrow(WompiError);
    // Crucial: exactly 1 attempt because 400 is not retriable
    expect(attempts).toBe(1);
  });

  it("sends FormData bodies without overriding the multipart boundary", async () => {
    let capturedReq: Request | null = null;
    const mockFetch = vi.fn().mockImplementation(async (req: Request) => {
      capturedReq = req;
      return new Response(JSON.stringify({ urlFirma: "https://wompi.sv/firma.png" }), {
        status: 200,
      });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const formData = new FormData();
    formData.append("file", new Blob(["signature"], { type: "image/png" }), "firma.png");

    const result = await http.request<{ urlFirma: string }>("POST", "/firma", { body: formData });

    expect(result.urlFirma).toBe("https://wompi.sv/firma.png");
    const req = capturedReq as unknown as Request;
    expect(req.headers.get("Content-Type")).toMatch(/^multipart\/form-data; boundary=/);
  });

  it("handles 401 by invalidating token and retrying once with fresh token", async () => {
    const authManager = createMockAuthManager("fresh_token");
    let attempts = 0;

    const mockFetch = vi.fn().mockImplementation(async () => {
      attempts++;
      if (attempts === 1) {
        return new Response("Unauthorized", { status: 401 });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const res = await http.request<{ success: boolean }>("GET", "/protected");
    expect(res.success).toBe(true);
    expect(attempts).toBe(2);
    expect(authManager.invalidateToken).toHaveBeenCalledTimes(1);
  });

  it("does NOT retry a POST that times out: exactly one request is sent", async () => {
    let attempts = 0;
    const mockFetch = vi.fn().mockImplementation((req: Request) => {
      attempts++;
      // Never resolves: only the client-side timeout aborts it, mimicking
      // POST /Tokenizacion (~31s) against the real API.
      return new Promise<Response>((_resolve, reject) => {
        req.signal.addEventListener("abort", () =>
          reject(new DOMException("The operation was aborted.", "AbortError"))
        );
      });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      timeoutMs: 20,
      retry: { baseMs: 1, maxMs: 5, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(http.request("POST", "/Tokenizacion", { body: {} })).rejects.toThrow(WompiError);
    // A retry here used to create a duplicate token server-side.
    expect(attempts).toBe(1);
  });

  it("does NOT retry a POST on 5xx: writes are never auto-retried", async () => {
    let attempts = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      attempts++;
      return new Response("Internal Server Error", { status: 500 });
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      retry: { baseMs: 1, maxMs: 5, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(http.request("POST", "/EnlacePago", { body: {} })).rejects.toThrow(WompiError);
    expect(attempts).toBe(1);
  });

  it("still retries a GET that times out (idempotent reads)", async () => {
    let attempts = 0;
    const mockFetch = vi.fn().mockImplementation((req: Request) => {
      attempts++;
      if (attempts === 1) {
        return new Promise<Response>((_resolve, reject) => {
          req.signal.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "AbortError"))
          );
        });
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    });

    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      timeoutMs: 20,
      retry: { baseMs: 1, maxMs: 5, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const res = await http.request<{ ok: boolean }>("GET", "/slow");
    expect(res.ok).toBe(true);
    expect(attempts).toBe(2);
  });
});
