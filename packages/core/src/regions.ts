import type { WompiRegion } from "@wompikit/types";
import { WompiError } from "./errors.js";
import { formatMoney } from "./money.js";

export interface RegionEndpoints {
  authUrl: string;
  apiUrl: string;
  defaultCurrency: string;
}

/**
 * Explicit per-endpoint overrides for {@link getRegionEndpoints}.
 *
 * Unlike the legacy `customBaseUrl` argument (which replaces BOTH the API and
 * the auth server), these options replace a single endpoint each, so a custom
 * API host (proxy, mock, regional gateway) no longer breaks OAuth token
 * requests against `id.wompi.<region>`.
 */
export interface RegionEndpointOverrides {
  /** Base URL for the REST API only (e.g. `https://api.wompi.sv`). */
  apiBaseUrl?: string | undefined;
  /** Base URL for the OAuth2 auth server only (e.g. `https://id.wompi.sv`). */
  authBaseUrl?: string | undefined;
}

/**
 * Returns `true` when a custom endpoint URL is safe to send credentials to:
 * `https:` URLs, or `http:` URLs pointing at loopback for local development.
 *
 * @param url - Absolute URL to validate.
 */
export function isSecureEndpointUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol === "https:") return true;
  if (parsed.protocol !== "http:") return false;

  const hostname = parsed.hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function warnIfInsecureEndpoint(url: string, optionName: string): void {
  if (isSecureEndpointUrl(url)) return;

  console.warn(
    `[@wompikit/core] Insecure ${optionName} "${url}": use https:// (or http://localhost for local development). OAuth credentials and access tokens must never travel over plain HTTP.`
  );
}

export interface RegionMetadata extends RegionEndpoints {
  region: WompiRegion;
  countryName: string;
  supportedCurrencies: string[];
  locale: string;
  /**
   * Whether WompiKit ships reachable Wompi hosts for this region.
   *
   * Only El Salvador is verifiable: `docs.wompi.sv` documents the `sv` API and
   * the OAuth host `id.wompi.gt` / `id.wompi.pa` **do not resolve in DNS**
   * (checked 2026-10-06), so no access token can ever be obtained for them.
   * Metadata is still exposed for formatting purposes.
   */
  supported: boolean;
  /** Why the region cannot be used, when `supported` is `false`. */
  unsupportedReason?: string | undefined;
}

const UNSUPPORTED_GT =
  'WompiKit only ships verified endpoints for El Salvador ("sv"): the Guatemalan OAuth host id.wompi.gt does not resolve in DNS, so no access token can be obtained.';
const UNSUPPORTED_PA =
  'WompiKit only ships verified endpoints for El Salvador ("sv"): the Panamanian OAuth host id.wompi.pa does not resolve in DNS, so no access token can be obtained.';

export const REGIONAL_METADATA: Record<WompiRegion, RegionMetadata> = {
  sv: {
    region: "sv",
    countryName: "El Salvador",
    authUrl: "https://id.wompi.sv",
    apiUrl: "https://api.wompi.sv",
    defaultCurrency: "USD",
    supportedCurrencies: ["USD", "BTC"],
    locale: "es-SV",
    supported: true,
  },
  gt: {
    region: "gt",
    countryName: "Guatemala",
    authUrl: "https://id.wompi.gt",
    apiUrl: "https://api.wompi.gt",
    defaultCurrency: "GTQ",
    supportedCurrencies: ["GTQ", "USD"],
    locale: "es-GT",
    supported: false,
    unsupportedReason: UNSUPPORTED_GT,
  },
  pa: {
    region: "pa",
    countryName: "Panamá",
    authUrl: "https://id.wompi.pa",
    apiUrl: "https://api.wompi.pa",
    defaultCurrency: "USD",
    supportedCurrencies: ["USD", "PAB"],
    locale: "es-PA",
    supported: false,
    unsupportedReason: UNSUPPORTED_PA,
  },
};

/**
 * Returns `true` when the region has reachable, verified Wompi hosts.
 *
 * @param region - Wompi region (`sv`, `gt`, `pa`).
 */
export function isSupportedRegion(region: WompiRegion): boolean {
  return (REGIONAL_METADATA[region] ?? REGIONAL_METADATA.sv).supported;
}

export const REGIONAL_ENDPOINTS: Record<WompiRegion, RegionEndpoints> = {
  sv: {
    authUrl: REGIONAL_METADATA.sv.authUrl,
    apiUrl: REGIONAL_METADATA.sv.apiUrl,
    defaultCurrency: REGIONAL_METADATA.sv.defaultCurrency,
  },
  gt: {
    authUrl: REGIONAL_METADATA.gt.authUrl,
    apiUrl: REGIONAL_METADATA.gt.apiUrl,
    defaultCurrency: REGIONAL_METADATA.gt.defaultCurrency,
  },
  pa: {
    authUrl: REGIONAL_METADATA.pa.authUrl,
    apiUrl: REGIONAL_METADATA.pa.apiUrl,
    defaultCurrency: REGIONAL_METADATA.pa.defaultCurrency,
  },
};

/**
 * Resolves the API and auth endpoints for a region.
 *
 * Regions whose Wompi hosts are not reachable (`gt`, `pa` — see
 * {@link RegionMetadata.supported}) throw a `WOMPIKIT_CONFIG_INVALID`
 * {@link WompiError} instead of returning URLs that can only fail later: their
 * OAuth host does not resolve in DNS, so `WompiClient` would never obtain a
 * token. Pass **both** `apiBaseUrl` and `authBaseUrl` (or the legacy
 * `customBaseUrl`) to point at hosts you know work.
 *
 * @param region - Wompi region (`sv`, `gt`, `pa`). Defaults to `sv`.
 * @param customBaseUrl - Legacy override applied to BOTH `apiUrl` and
 *   `authUrl`. Kept for backwards compatibility; prefer
 *   {@link RegionEndpointOverrides.apiBaseUrl} / {@link RegionEndpointOverrides.authBaseUrl}
 *   when only one endpoint should change.
 * @param overrides - Explicit per-endpoint overrides. These win over
 *   `customBaseUrl`. Insecure URLs (`http:` outside loopback) are reported
 *   through `console.warn`.
 * @throws {WompiError} `WOMPIKIT_CONFIG_INVALID` when the region is not
 *   supported and both endpoints were not explicitly overridden.
 */
export function getRegionEndpoints(
  region: WompiRegion = "sv",
  customBaseUrl?: string,
  overrides: RegionEndpointOverrides = {}
): RegionEndpoints {
  const base = REGIONAL_ENDPOINTS[region] ?? REGIONAL_ENDPOINTS.sv;
  const meta = getRegionMetadata(region);

  const apiOverridden = Boolean(customBaseUrl) || Boolean(overrides.apiBaseUrl);
  const authOverridden = Boolean(customBaseUrl) || Boolean(overrides.authBaseUrl);

  if (!meta.supported && !(apiOverridden && authOverridden)) {
    throw WompiError.unsupportedRegion(
      `${meta.unsupportedReason ?? `Wompi region "${region}" is not supported.`} ` +
        `If you have working ${region.toUpperCase()} hosts, pass both \`apiBaseUrl\` and \`authBaseUrl\` explicitly ` +
        `(currently: api=${overrides.apiBaseUrl ?? customBaseUrl ?? base.apiUrl}, auth=${overrides.authBaseUrl ?? customBaseUrl ?? base.authUrl}).`
    );
  }

  let apiUrl = base.apiUrl;
  let authUrl = base.authUrl;

  if (customBaseUrl) {
    apiUrl = customBaseUrl;
    authUrl = customBaseUrl;
    warnIfInsecureEndpoint(customBaseUrl, "baseUrl");
  }

  if (overrides.apiBaseUrl) {
    apiUrl = overrides.apiBaseUrl;
    warnIfInsecureEndpoint(overrides.apiBaseUrl, "apiBaseUrl");
  }

  if (overrides.authBaseUrl) {
    authUrl = overrides.authBaseUrl;
    warnIfInsecureEndpoint(overrides.authBaseUrl, "authBaseUrl");
  }

  return {
    authUrl,
    apiUrl,
    defaultCurrency: base.defaultCurrency,
  };
}

export function getRegionMetadata(region: WompiRegion = "sv"): RegionMetadata {
  return REGIONAL_METADATA[region] ?? REGIONAL_METADATA.sv;
}

export function isSupportedRegionalCurrency(region: WompiRegion, currency: string): boolean {
  const meta = getRegionMetadata(region);
  return meta.supportedCurrencies.includes(currency.toUpperCase());
}

export function formatRegionalMoney(
  cents: number,
  region: WompiRegion = "sv",
  currency?: string
): string {
  const meta = getRegionMetadata(region);
  const selectedCurrency = currency ?? meta.defaultCurrency;
  return formatMoney(cents, selectedCurrency, meta.locale);
}
