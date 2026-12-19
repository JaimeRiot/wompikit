const MIN_PORTAL_SECRET_LENGTH = 32;

/**
 * Reads and validates the customer-portal signing secret.
 *
 * There is deliberately no fallback: a well-known default secret would let
 * anyone forge a portal session token for any customerId. Fails fast at boot
 * (src/index.ts) and at first use here.
 */
export function getPortalSecret(): string {
  const secret = process.env.PORTAL_SECRET;

  if (!secret || secret.length === 0) {
    throw new Error(
      "PORTAL_SECRET is required but not set. Generate a strong secret (at least 32 characters) and configure it in the environment. See apps/api/.env.example."
    );
  }

  if (secret.length < MIN_PORTAL_SECRET_LENGTH) {
    throw new Error(
      `PORTAL_SECRET must be at least ${MIN_PORTAL_SECRET_LENGTH} characters long (received ${secret.length}). Generate one with: openssl rand -base64 48`
    );
  }

  return secret;
}

export class UnsafeReturnUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeReturnUrlError";
  }
}

/**
 * Validates the `returnUrl` that the customer portal will send the customer
 * back to. Only absolute https URLs are accepted, so `javascript:`, `data:`
 * and plain `http:` values are rejected. When PORTAL_RETURN_URL_ALLOWLIST is
 * set (comma-separated hostnames), the URL host must be in that list.
 */
export function assertSafeReturnUrl(returnUrl: string): URL {
  let url: URL;
  try {
    url = new URL(returnUrl);
  } catch {
    throw new UnsafeReturnUrlError("returnUrl must be a valid absolute URL");
  }

  if (url.protocol !== "https:") {
    throw new UnsafeReturnUrlError("returnUrl must use https://");
  }

  const allowlist = (process.env.PORTAL_RETURN_URL_ALLOWLIST ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host.length > 0);

  if (allowlist.length > 0 && !allowlist.includes(url.hostname.toLowerCase())) {
    throw new UnsafeReturnUrlError("returnUrl host is not in the allowed list");
  }

  return url;
}
