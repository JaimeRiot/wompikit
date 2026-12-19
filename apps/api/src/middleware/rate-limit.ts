import { isIP } from "node:net";
import type { Context, Next } from "hono";

/**
 * Minimal in-memory limiter for authentication endpoints.
 *
 * Scope: single-process protection against brute force / credential stuffing.
 * It is intentionally dependency-free; a multi-instance deployment should
 * move this to a shared store (Redis) or an edge rate limiter.
 *
 * Only failed attempts (HTTP 401) count towards the limit and a successful
 * login clears the bucket, so legitimate users are not locked out by their
 * own successful sign-ins.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

export interface FailedAttemptRateLimitOptions {
  windowMs: number;
  max: number;
  /** Builds the bucket key (e.g. `${ip}:${email}`). May be async. */
  key: (c: Context) => Promise<string> | string;
  message?: string;
}

const MAX_TRACKED_KEYS = 10_000;

export function failedAttemptRateLimit(options: FailedAttemptRateLimitOptions) {
  const buckets = new Map<string, Bucket>();

  function evictExpired(now: number): void {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  return async (c: Context, next: Next) => {
    const now = Date.now();
    const key = await options.key(c);

    const existing = buckets.get(key);
    if (existing && existing.resetAt <= now) {
      buckets.delete(key);
    }

    const bucket = buckets.get(key);
    if (bucket && bucket.count >= options.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      c.header("Retry-After", String(retryAfterSeconds));
      return c.json(
        {
          success: false,
          error: options.message ?? "Too many failed attempts. Please try again later.",
        },
        429
      );
    }

    await next();

    if (c.res.status === 401) {
      const current = buckets.get(key);
      const nextBucket =
        current && current.resetAt > now
          ? { count: current.count + 1, resetAt: current.resetAt }
          : { count: 1, resetAt: now + options.windowMs };
      buckets.set(key, nextBucket);
      if (buckets.size > MAX_TRACKED_KEYS) evictExpired(now);
    } else if (c.res.status < 400) {
      buckets.delete(key);
    }

    return undefined;
  };
}

/**
 * Deployment assumption for client IP resolution.
 *
 * `X-Forwarded-For` and `X-Real-IP` are attacker-controlled unless the request
 * necessarily traversed a trusted reverse proxy. `TRUSTED_PROXY_HOPS` states
 * how many proxies sit in front of this process (default 0 = directly
 * exposed):
 *
 * - 0 hops: both headers are ignored and only the TCP socket address is used.
 *   A client cannot mint arbitrary buckets by changing a header, and clients
 *   without a socket address (e.g. tests) share the "unknown" bucket.
 * - N > 0 hops: the client IP is the Nth entry counted from the right of
 *   `X-Forwarded-For`, because the trusted proxies are exactly the ones that
 *   appended the rightmost N values. `X-Real-IP` is used only as a fallback
 *   and is trusted under the same assumption.
 *
 * This is only safe when the deployment guarantees that every request reaches
 * the process through those proxies (e.g. the proxy is the only ingress and
 * the app port is not publicly reachable). Misconfiguring N re-opens the
 * spoofing hole.
 */
function getTrustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS;
  if (!raw) return 0;

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Socket peer address exposed by @hono/node-server, when available. */
function getSocketAddress(c: Context): string | undefined {
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  const remote = env?.incoming?.socket?.remoteAddress;
  return typeof remote === "string" && remote.length > 0 ? remote : undefined;
}

/**
 * Best-effort client IP for rate-limit keys.
 *
 * Never trusts a header that a client could set on its own: proxy headers are
 * only read when `TRUSTED_PROXY_HOPS` explicitly declares a trusted proxy
 * chain, and even then only well-formed IP values are accepted so a header
 * cannot inject an arbitrary bucket key.
 */
export function getClientIp(c: Context): string {
  const hops = getTrustedProxyHops();

  if (hops > 0) {
    const forwarded = c.req.header("x-forwarded-for");
    if (forwarded) {
      const chain = forwarded
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value.length > 0);

      // The rightmost N entries were appended by the trusted proxies; the
      // entry at position (length - hops) is the peer they saw. When the
      // chain is shorter than expected, fall back to its leftmost value.
      const candidate = chain[chain.length - hops] ?? chain[0];
      if (candidate && isIP(candidate) !== 0) return candidate;
    }

    const realIp = c.req.header("x-real-ip")?.trim();
    if (realIp && isIP(realIp) !== 0) return realIp;
  }

  return getSocketAddress(c) ?? "unknown";
}
