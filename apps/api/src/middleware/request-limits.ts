import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";

/**
 * Maximum accepted request body size. Applied globally in app.ts and again
 * explicitly on the public webhook ingest route. Without it, an unauthenticated
 * caller could stream an arbitrarily large body into memory before tenant and
 * signature validation runs (memory-exhaustion DoS).
 */
export const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

export function payloadTooLargeHandler(c: Context) {
  return c.json({ success: false, error: "Payload too large" }, 413);
}

export function requestBodyLimit(maxSize: number = MAX_BODY_BYTES) {
  return bodyLimit({ maxSize, onError: payloadTooLargeHandler });
}
