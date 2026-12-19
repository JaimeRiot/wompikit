import { describe, expect, it, vi } from "vitest";
import { WompiClient } from "./client.js";
import { WompiError } from "./errors.js";

describe("WompiClient", () => {
  it("initializes with default region and builds all resources", () => {
    const client = new WompiClient({
      clientId: "id_123",
      clientSecret: "secret_123",
    });

    expect(client.paymentLinks).toBeDefined();
    expect(client.recurring).toBeDefined();
    expect(client.transactions).toBeDefined();
    expect(client.tokenization).toBeDefined();
    expect(client.qr).toBeDefined();
    expect(client.bitcoin).toBeDefined();
    expect(client.quickPay).toBeDefined();
    expect(client.account).toBeDefined();
    expect(client.business).toBeDefined();
    expect(client.tapOnPhone).toBeDefined();
    expect(client.mpos).toBeDefined();
    expect(client.statistics).toBeDefined();
    expect(client.receipts).toBeDefined();
    expect(client.regions).toBeDefined();
  });

  it("throws validation error client-side before any network call if input is invalid", async () => {
    const mockFetch = vi.fn();
    const client = new WompiClient({
      clientId: "id_123",
      clientSecret: "secret_123",
      fetch: mockFetch as unknown as typeof fetch,
    });

    // monto is below the API minimum (0.01 USD) and nombreProducto is empty
    await expect(
      client.paymentLinks.create({
        nombreProducto: "",
        monto: -50,
      })
    ).rejects.toThrow(WompiError);

    // Assert that zero network calls were made
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("successfully creates a payment link when input is valid", async () => {
    const mockFetch = vi.fn().mockImplementation(async (req: Request | string) => {
      const url = typeof req === "string" ? req : req.url;
      if (url.includes("/connect/token")) {
        return new Response(
          JSON.stringify({
            access_token: "mock_jwt_token",
            expires_in: 3600,
            token_type: "Bearer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/EnlacePago")) {
        return new Response(
          JSON.stringify({
            idEnlace: 66,
            urlEnlace: "https://wompi.sv/l/abc",
            urlEnlaceLargo: "https://wompi.sv/enlace/abc",
            urlQrCodeEnlace: "https://wompi.sv/qr/abc",
            estaProductivo: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const client = new WompiClient({
      clientId: "id_123",
      clientSecret: "secret_123",
      fetch: mockFetch as unknown as typeof fetch,
    });

    const link = await client.paymentLinks.create({
      nombreProducto: "Plan Premium",
      monto: 35,
    });

    expect(link.idEnlace).toBe(66);
    expect(link.urlEnlace).toBe("https://wompi.sv/l/abc");
    expect(mockFetch).toHaveBeenCalledTimes(2); // 1 token request + 1 payment link request
  });

  it("routes OAuth and API calls to apiBaseUrl/authBaseUrl separately", async () => {
    const requestedUrls: string[] = [];
    const mockFetch = vi.fn().mockImplementation(async (req: Request | string) => {
      const url = typeof req === "string" ? req : req.url;
      requestedUrls.push(url);
      if (url.includes("/connect/token")) {
        return new Response(
          JSON.stringify({
            access_token: "mock_jwt_token",
            expires_in: 3600,
            token_type: "Bearer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const client = new WompiClient({
      clientId: "id_123",
      clientSecret: "secret_123",
      apiBaseUrl: "https://api.proxy.local",
      authBaseUrl: "https://auth.mock.local",
      fetch: mockFetch as unknown as typeof fetch,
    });

    await client.account.get();

    expect(requestedUrls[0]).toBe("https://auth.mock.local/connect/token");
    expect(requestedUrls[1]).toBe("https://api.proxy.local/Cuenta");
  });

  it("keeps baseUrl overriding both endpoints for backwards compatibility", async () => {
    const requestedUrls: string[] = [];
    const mockFetch = vi.fn().mockImplementation(async (req: Request | string) => {
      const url = typeof req === "string" ? req : req.url;
      requestedUrls.push(url);
      if (url.includes("/connect/token")) {
        return new Response(
          JSON.stringify({
            access_token: "mock_jwt_token",
            expires_in: 3600,
            token_type: "Bearer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const client = new WompiClient({
      clientId: "id_123",
      clientSecret: "secret_123",
      baseUrl: "https://sandbox.mock.local",
      fetch: mockFetch as unknown as typeof fetch,
    });

    await client.account.get();

    expect(requestedUrls[0]).toBe("https://sandbox.mock.local/connect/token");
    expect(requestedUrls[1]).toBe("https://sandbox.mock.local/Cuenta");
  });
});
