import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";

const MIN_JWT_SECRET_LENGTH = 32;

/**
 * Reads and validates the JWT signing secret.
 *
 * There is deliberately no fallback: a missing or weak secret throws a clear
 * error (fail-fast at server boot via `src/index.ts`, and at first use here)
 * instead of silently signing sessions with a well-known default.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length === 0) {
    throw new Error(
      "JWT_SECRET is required but not set. Generate a strong secret (at least 32 characters) and configure it in the environment. See apps/api/.env.example."
    );
  }

  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long (received ${secret.length}). Generate one with: openssl rand -base64 48`
    );
  }

  return secret;
}

export interface TokenPayload {
  userId: string;
  tenantId: string;
  email: string;
  role: string;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;

  const hashBuffer = scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, "hex");

  if (hashBuffer.length !== keyBuffer.length) return false;
  return timingSafeEqual(hashBuffer, keyBuffer);
}

export function signJwt(payload: TokenPayload, expiresIn: string | number = "7d"): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn,
  } as jwt.SignOptions);
}

export function verifyJwt(token: string): TokenPayload | null {
  // Resolve the secret outside the try block so a misconfigured environment
  // fails loudly instead of being reported as an invalid token.
  const secret = getJwtSecret();

  try {
    // Pin the algorithm: without this, jsonwebtoken accepts any HMAC variant
    // (HS256/HS384/HS512) signed with the same secret.
    return jwt.verify(token, secret, { algorithms: ["HS256"] }) as TokenPayload;
  } catch {
    return null;
  }
}

export function generateApiKey(environment: "live" | "test" = "live"): {
  rawKey: string;
  prefix: string;
  hash: string;
} {
  const prefix = environment === "live" ? "wk_live_" : "wk_test_";
  const randomPart = randomBytes(24).toString("hex");
  const rawKey = `${prefix}${randomPart}`;
  const hash = hashApiKey(rawKey);

  return { rawKey, prefix, hash };
}

export function hashApiKey(apiKey: string): string {
  // codeql[js/insufficient-password-hash] -- API keys are 192-bit random tokens,
  // not low-entropy passwords. A fast deterministic digest is required for the
  // exact-match lookup in apiKeys.keyHash; a salted slow KDF would break it.
  return createHash("sha256").update(apiKey).digest("hex");
}
