import { afterEach, describe, expect, it, vi } from "vitest";
import { WompiError, WompiErrorCode } from "./errors.js";
import {
  formatRegionalMoney,
  getRegionEndpoints,
  getRegionMetadata,
  isSecureEndpointUrl,
  isSupportedRegion,
  isSupportedRegionalCurrency,
} from "./regions.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Regional Multi-Country Engine (SV, GT, PA)", () => {
  it("provides correct endpoints for El Salvador (SV)", () => {
    const ep = getRegionEndpoints("sv");
    expect(ep.apiUrl).toBe("https://api.wompi.sv");
    expect(ep.authUrl).toBe("https://id.wompi.sv");
    expect(ep.defaultCurrency).toBe("USD");
  });

  it("only reports El Salvador as supported", () => {
    expect(isSupportedRegion("sv")).toBe(true);
    expect(isSupportedRegion("gt")).toBe(false);
    expect(isSupportedRegion("pa")).toBe(false);

    expect(getRegionMetadata("gt").supported).toBe(false);
    expect(getRegionMetadata("pa").unsupportedReason).toContain("id.wompi.pa");
  });

  it("throws a config error for Guatemala and Panamá instead of returning dead hosts", () => {
    // `id.wompi.gt` / `id.wompi.pa` do not resolve in DNS (checked 2026-10-06),
    // so returning endpoints would only defer the failure to the OAuth call.
    for (const region of ["gt", "pa"] as const) {
      try {
        getRegionEndpoints(region);
        throw new Error("getRegionEndpoints should have thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(WompiError);
        expect((err as WompiError).code).toBe(WompiErrorCode.CONFIG_INVALID);
        expect((err as WompiError).message).toContain(
          "only ships verified endpoints for El Salvador"
        );
      }
    }
  });

  it("allows an unsupported region when BOTH endpoints are explicitly overridden", () => {
    const endpoints = getRegionEndpoints("gt", undefined, {
      apiBaseUrl: "https://api.gt.local",
      authBaseUrl: "https://auth.gt.local",
    });

    expect(endpoints.apiUrl).toBe("https://api.gt.local");
    expect(endpoints.authUrl).toBe("https://auth.gt.local");
    expect(endpoints.defaultCurrency).toBe("GTQ");

    // The legacy single override covers both endpoints, so it also opts in.
    const legacy = getRegionEndpoints("pa", "https://pa.mock.local");
    expect(legacy.apiUrl).toBe("https://pa.mock.local");
    expect(legacy.authUrl).toBe("https://pa.mock.local");
  });

  it("validates supported currencies per region", () => {
    expect(isSupportedRegionalCurrency("sv", "USD")).toBe(true);
    expect(isSupportedRegionalCurrency("sv", "BTC")).toBe(true);
    expect(isSupportedRegionalCurrency("sv", "GTQ")).toBe(false);

    expect(isSupportedRegionalCurrency("gt", "GTQ")).toBe(true);
    expect(isSupportedRegionalCurrency("gt", "USD")).toBe(true);

    expect(isSupportedRegionalCurrency("pa", "USD")).toBe(true);
    expect(isSupportedRegionalCurrency("pa", "PAB")).toBe(true);
  });

  it("formats regional money properly with native currency and locale", () => {
    const svMoney = formatRegionalMoney(2500, "sv");
    expect(svMoney).toContain("25");

    const gtMoney = formatRegionalMoney(2500, "gt");
    expect(gtMoney).toContain("25");

    const paMoney = formatRegionalMoney(2500, "pa");
    expect(paMoney).toContain("25");
  });

  it("honors custom base URL override", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const custom = getRegionEndpoints("sv", "https://api.mock.local");
    expect(custom.apiUrl).toBe("https://api.mock.local");
    expect(custom.authUrl).toBe("https://api.mock.local");
    expect(custom.defaultCurrency).toBe("USD");
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("apiBaseUrl overrides the API endpoint without breaking OAuth", () => {
    const endpoints = getRegionEndpoints("sv", undefined, {
      apiBaseUrl: "https://api.proxy.local",
    });

    expect(endpoints.apiUrl).toBe("https://api.proxy.local");
    // OAuth keeps talking to the real auth server.
    expect(endpoints.authUrl).toBe("https://id.wompi.sv");
    expect(endpoints.defaultCurrency).toBe("USD");
  });

  it("authBaseUrl overrides the auth endpoint only", () => {
    const endpoints = getRegionEndpoints("sv", undefined, {
      authBaseUrl: "https://auth.mock.local",
    });

    expect(endpoints.authUrl).toBe("https://auth.mock.local");
    expect(endpoints.apiUrl).toBe("https://api.wompi.sv");
    expect(endpoints.defaultCurrency).toBe("USD");
  });

  it("explicit per-endpoint overrides win over the legacy baseUrl", () => {
    const endpoints = getRegionEndpoints("sv", "https://legacy.mock.local", {
      apiBaseUrl: "https://api.mock.local",
      authBaseUrl: "https://auth.mock.local",
    });

    expect(endpoints.apiUrl).toBe("https://api.mock.local");
    expect(endpoints.authUrl).toBe("https://auth.mock.local");

    // A partial override still falls back to baseUrl for the other endpoint.
    const partial = getRegionEndpoints("sv", "https://legacy.mock.local", {
      authBaseUrl: "https://auth.mock.local",
    });
    expect(partial.apiUrl).toBe("https://legacy.mock.local");
    expect(partial.authUrl).toBe("https://auth.mock.local");
  });

  it("warns when a custom endpoint is not https (or localhost http)", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    getRegionEndpoints("sv", undefined, { apiBaseUrl: "http://api.mock.local" });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Insecure apiBaseUrl");

    getRegionEndpoints("sv", "http://legacy.mock.local");
    expect(warnSpy).toHaveBeenCalledTimes(2);

    // https and loopback http are accepted silently.
    getRegionEndpoints("sv", undefined, {
      apiBaseUrl: "https://api.mock.local",
      authBaseUrl: "http://localhost:4010",
    });
    expect(warnSpy).toHaveBeenCalledTimes(2);

    warnSpy.mockRestore();
  });

  it("isSecureEndpointUrl accepts https and loopback http only", () => {
    expect(isSecureEndpointUrl("https://api.wompi.sv")).toBe(true);
    expect(isSecureEndpointUrl("http://localhost:3000")).toBe(true);
    expect(isSecureEndpointUrl("http://127.0.0.1:8080")).toBe(true);
    expect(isSecureEndpointUrl("http://[::1]:8080")).toBe(true);

    expect(isSecureEndpointUrl("http://api.wompi.sv")).toBe(false);
    expect(isSecureEndpointUrl("ftp://api.wompi.sv")).toBe(false);
    expect(isSecureEndpointUrl("not-a-url")).toBe(false);
  });
});
