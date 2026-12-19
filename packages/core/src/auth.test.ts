import { describe, expect, it, vi } from "vitest";
import { AuthManager } from "./auth.js";
import { WompiError, WompiErrorCode } from "./errors.js";

describe("AuthManager", () => {
  it("throws validation error if credentials are missing", () => {
    expect(
      () =>
        new AuthManager({
          clientId: "",
          clientSecret: "",
          authUrl: "https://id.wompi.sv",
        })
    ).toThrow(WompiError);
  });

  it("fetches a new OAuth token successfully and caches it", async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      callCount++;
      return new Response(
        JSON.stringify({
          access_token: "test_token_xyz",
          expires_in: 3600,
          token_type: "Bearer",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const auth = new AuthManager({
      clientId: "client_id",
      clientSecret: "client_secret",
      authUrl: "https://id.wompi.sv",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const token1 = await auth.getAccessToken();
    expect(token1).toBe("test_token_xyz");
    expect(callCount).toBe(1);

    // Second call should use cache, no new network request
    const token2 = await auth.getAccessToken();
    expect(token2).toBe("test_token_xyz");
    expect(callCount).toBe(1);
  });

  it("deduplicates concurrent requests using single-flight mutex (no thundering herd)", async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      callCount++;
      // Simulate network delay
      await new Promise((resolve) => setTimeout(resolve, 30));
      return new Response(
        JSON.stringify({
          access_token: "concurrent_token_abc",
          expires_in: 3600,
          token_type: "Bearer",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const auth = new AuthManager({
      clientId: "client_id",
      clientSecret: "client_secret",
      authUrl: "https://id.wompi.sv",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    // Fire 10 simultaneous token requests
    const results = await Promise.all([
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
      auth.getAccessToken(),
    ]);

    for (const token of results) {
      expect(token).toBe("concurrent_token_abc");
    }

    // Crucial assertion: Exactly 1 HTTP request made despite 10 simultaneous callers!
    expect(callCount).toBe(1);
  });

  it("handles token invalidation and forces a refresh", async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      callCount++;
      return new Response(
        JSON.stringify({
          access_token: `token_attempt_${callCount}`,
          expires_in: 3600,
          token_type: "Bearer",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const auth = new AuthManager({
      clientId: "client_id",
      clientSecret: "client_secret",
      authUrl: "https://id.wompi.sv",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const token1 = await auth.getAccessToken();
    expect(token1).toBe("token_attempt_1");

    auth.invalidateToken();

    const token2 = await auth.getAccessToken();
    expect(token2).toBe("token_attempt_2");
    expect(callCount).toBe(2);
  });

  it("surfaces the real token endpoint status instead of a hardcoded 401", async () => {
    const mockFetch = vi
      .fn()
      .mockImplementation(
        async () => new Response(JSON.stringify({ error: "invalid_client" }), { status: 400 })
      );

    const auth = new AuthManager({
      clientId: "client_id",
      clientSecret: "client_secret",
      authUrl: "https://id.wompi.sv",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    await expect(auth.getAccessToken()).rejects.toMatchObject({
      code: WompiErrorCode.AUTH_FAILED,
      statusCode: 400,
    });
  });
});
