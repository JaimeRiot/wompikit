import { createHmac, timingSafeEqual } from "node:crypto";
import { nanoid } from "nanoid";

export interface CreatePortalSessionOptions {
  customerId: string;
  secret: string;
  returnUrl: string;
  baseUrl?: string | undefined;
  expiresInMinutes?: number | undefined;
}

export interface PortalSession {
  id: string;
  customerId: string;
  token: string;
  url: string;
  returnUrl: string;
  expiresAt: string;
}

export interface PortalTokenPayload {
  sessionId: string;
  customerId: string;
  exp: number;
}

export class UnsafeReturnUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeReturnUrlError";
  }
}

/**
 * Only absolute https URLs are valid return targets. This rejects
 * `javascript:`, `data:` and other schemes that could be embedded by the
 * portal as an open redirect / XSS vector.
 */
function assertSafeReturnUrl(returnUrl: string): void {
  let url: URL;
  try {
    url = new URL(returnUrl);
  } catch {
    throw new UnsafeReturnUrlError("returnUrl must be a valid absolute URL");
  }
  if (url.protocol !== "https:") {
    throw new UnsafeReturnUrlError("returnUrl must use https://");
  }
}

/**
 * Creates a signed, tamper-proof session for the Customer Portal.
 */
export function createPortalSession(options: CreatePortalSessionOptions): PortalSession {
  const {
    customerId,
    secret,
    returnUrl,
    baseUrl = "https://billing.wompikit.dev",
    expiresInMinutes = 60,
  } = options;

  assertSafeReturnUrl(returnUrl);

  const sessionId = `pts_${nanoid(20)}`;
  const exp = Date.now() + expiresInMinutes * 60 * 1000;

  const payload: PortalTokenPayload = {
    sessionId,
    customerId,
    exp,
  };

  const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(payloadBase64).digest("base64url");
  const token = `${payloadBase64}.${signature}`;

  const cleanBase = baseUrl.replace(/\/$/, "");
  const url = `${cleanBase}/portal?token=${token}&return_url=${encodeURIComponent(returnUrl)}`;

  return {
    id: sessionId,
    customerId,
    token,
    url,
    returnUrl,
    expiresAt: new Date(exp).toISOString(),
  };
}

/**
 * Verifies a customer portal token signature and expiration.
 */
export function verifyPortalSession(
  token: string,
  secret: string
): { valid: true; payload: PortalTokenPayload } | { valid: false; error: string } {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Malformed portal token" };
  }

  const [payloadBase64, providedSig] = parts as [string, string];

  const expectedSig = createHmac("sha256", secret).update(payloadBase64).digest("base64url");

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, error: "Invalid token signature" };
  }

  try {
    const rawJson = Buffer.from(payloadBase64, "base64url").toString("utf-8");
    const payload = JSON.parse(rawJson) as PortalTokenPayload;

    if (Date.now() > payload.exp) {
      return { valid: false, error: "Portal session has expired" };
    }

    return { valid: true, payload };
  } catch {
    return { valid: false, error: "Failed to parse token payload" };
  }
}
