import { getEventListeners } from "node:events";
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

  it("rejects an already-aborted signal without sending the request or fetching a token", async () => {
    const controller = new AbortController();
    controller.abort();
    const mockFetch = vi.fn(async () => Response.json({ ok: true }));
    const authManager = createMockAuthManager();
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const request = http.request("GET", "/test", { options: { signal: controller.signal } });

    await expect(request).rejects.toMatchObject({
      code: "WOMPIKIT_NETWORK_ERROR",
      message: expect.stringContaining("Request aborted by the caller"),
    });
    await expect(request).rejects.toBeInstanceOf(WompiError);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(authManager.getAccessToken).not.toHaveBeenCalled();
  });

  it("rejects when the caller aborts while waiting for the access token", async () => {
    const controller = new AbortController();
    const authManager = {
      getAccessToken: vi.fn(async () => {
        controller.abort();
        return "test-token";
      }),
      invalidateToken: vi.fn(),
    } as unknown as AuthManager;
    const mockFetch = vi.fn(async () => Response.json({ ok: true }));
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(
      http.request("POST", "/test", { options: { signal: controller.signal } })
    ).rejects.toMatchObject({
      code: "WOMPIKIT_NETWORK_ERROR",
      message: expect.stringContaining("Request aborted by the caller"),
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("removes its abort listener from a reused external signal after each request", async () => {
    const signal = new AbortController().signal;
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      fetchFn: vi.fn(async () => Response.json({ ok: true })) as unknown as typeof fetch,
    });

    for (let i = 0; i < 3; i++) {
      await http.request("GET", "/test", { options: { signal } });
    }

    expect(getEventListeners(signal, "abort")).toHaveLength(0);
  });

  it("removes the abort listener when the attempt fails", async () => {
    const signal = new AbortController().signal;
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      retry: { maxAttempts: 1 },
      fetchFn: vi.fn(async () => {
        throw new Error("connection reset");
      }) as unknown as typeof fetch,
    });

    await expect(http.request("GET", "/test", { options: { signal } })).rejects.toThrow(WompiError);
    expect(getEventListeners(signal, "abort")).toHaveLength(0);
  });

  it("aborts an in-flight body read when the caller signal aborts", async () => {
    const controller = new AbortController();
    const mockFetch = vi.fn(
      async (req: Request) =>
        new Response(
          new ReadableStream({
            start(streamController) {
              req.signal.addEventListener("abort", () =>
                streamController.error(new Error("aborted"))
              );
            },
          })
        )
    );
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      timeoutMs: 1000,
      retry: { baseMs: 1, maxMs: 5, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const request = http.request("GET", "/stream", { options: { signal: controller.signal } });
    setTimeout(() => controller.abort(), 10);

    await expect(request).rejects.toMatchObject({
      code: "WOMPIKIT_NETWORK_ERROR",
      message: expect.stringContaining("Request aborted by the caller"),
    });
    // A caller abort is terminal: the GET must not be retried.
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("times out while reading a stalled response body", async () => {
    let releaseStream: (() => void) | undefined;
    const mockFetch = vi.fn(
      async (req: Request) =>
        new Response(
          new ReadableStream({
            start(streamController) {
              releaseStream = () => streamController.error(new Error("test cleanup"));
              req.signal.addEventListener("abort", () =>
                streamController.error(new Error("aborted"))
              );
            },
          })
        )
    );
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      timeoutMs: 20,
      retry: { maxAttempts: 1 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    let failure: unknown;
    const request = http.request("GET", "/stalled-body").catch((err: unknown) => {
      failure = err;
      throw err;
    });
    const outcome = await Promise.race([
      request.then(
        () => "resolved",
        () => "rejected"
      ),
      new Promise<string>((resolve) => setTimeout(() => resolve("still pending"), 250)),
    ]);
    releaseStream?.();
    await request.catch(() => {});

    expect(outcome).toBe("rejected");
    expect(failure).toBeInstanceOf(WompiError);
    expect((failure as WompiError).message).toContain("Request timed out after 20ms");
  });

  it("retries a GET whose response body times out and recovers on the next attempt", async () => {
    let attempts = 0;
    const mockFetch = vi.fn(async (req: Request) => {
      attempts++;
      if (attempts === 1) {
        return new Response(
          new ReadableStream({
            start(streamController) {
              req.signal.addEventListener("abort", () =>
                streamController.error(new Error("aborted"))
              );
            },
          })
        );
      }
      return Response.json({ ok: true });
    });
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      timeoutMs: 20,
      retry: { baseMs: 1, maxMs: 5, maxAttempts: 3 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const res = await http.request<{ ok: boolean }>("GET", "/slow-body");
    expect(res.ok).toBe(true);
    expect(attempts).toBe(2);
  });

  it("times out while reading an error response body", async () => {
    const mockFetch = vi.fn(
      async (req: Request) =>
        new Response(
          new ReadableStream({
            start(streamController) {
              req.signal.addEventListener("abort", () =>
                streamController.error(new Error("aborted"))
              );
            },
          }),
          { status: 400 }
        )
    );
    const http = new HttpClient({
      baseUrl: "https://api.wompi.sv",
      authManager: createMockAuthManager(),
      timeoutMs: 20,
      retry: { maxAttempts: 1 },
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(http.request("POST", "/bad", { body: {} })).rejects.toThrow(
      /Request timed out after 20ms/
    );
  });
});
