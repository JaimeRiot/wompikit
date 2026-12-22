import { createHmac, timingSafeEqual } from "node:crypto";
import type { WompiWebhookPayload } from "@wompikit/types";
import { WebhookError } from "./errors.js";

export interface VerifyWebhookSignatureInput {
  /**
   * The raw HTTP request body as a string. Must NOT be pre-parsed by body-parser.
   */
  payload: string;
  /**
   * Signature header value (e.g. from wompi_hash or custom webhook secret).
   */
  signature: string;
  /**
   * The shared webhook secret configured in the Wompi merchant portal.
   */
  secret: string;
  /**
   * Maximum allowed age in seconds of the transaction to prevent replay attacks.
   * Defaults to 300 seconds (5 minutes). Set to 0 to disable timestamp verification.
   *
   * NOTE: this window is a WompiKit policy, **not** a Wompi requirement — the
   * official docs only ask for the HMAC check. It is measured against the
   * payload's `FechaTransaccion` (when the charge happened), not against the
   * delivery time, so a legitimately signed notification that arrives more than
   * `tolerance` seconds after the transaction is rejected with
   * `WEBHOOK_EXPIRED`. Raise it (or pass `0`) if you receive delayed or retried
   * notifications — for example slow 3DS completions.
   */
  tolerance?: number | undefined;
}

/**
 * Computes an HMAC SHA-256 hex digest for a webhook payload string using the merchant secret.
 */
export function generateWebhookSignature(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

/**
 * Cryptographically verifies that a webhook payload was signed by Wompi
 * using timing-safe buffer comparison and replay window validation.
 *
 * The payload must be a JSON object: valid signatures over `null`, arrays or
 * primitives are rejected with `WEBHOOK_MALFORMED` instead of being returned
 * as a `WompiWebhookPayload`.
 */
export function verifyWebhookSignature(input: VerifyWebhookSignatureInput): WompiWebhookPayload {
  const { payload, signature, secret, tolerance = 300 } = input;

  if (!payload || typeof payload !== "string") {
    throw WebhookError.malformed("Webhook payload must be a non-empty raw string");
  }

  if (!signature || typeof signature !== "string") {
    throw WebhookError.invalidSignature("Missing or empty webhook signature");
  }

  if (!secret || typeof secret !== "string") {
    throw WebhookError.invalidSignature("Missing webhook secret configuration");
  }

  const expectedSignature = generateWebhookSignature(payload, secret);

  // Hex digests are case-insensitive: Wompi documents lowercase (`x2`) but the
  // comparison must not depend on the sender's casing. The PHP SDK already
  // compares case-insensitively; this keeps both SDKs in parity.
  const receivedBuffer = Buffer.from(signature.trim().toLowerCase(), "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  // Constant-time length and equality comparison to prevent timing attacks
  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    throw WebhookError.invalidSignature("Webhook signature mismatch");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    throw WebhookError.malformed("Failed to parse webhook payload JSON");
  }

  // JSON.parse accepts `null`, arrays and primitives, but a Wompi webhook
  // payload is always a JSON object. Rejecting other shapes here keeps the
  // WompiWebhookPayload return contract and prevents TypeError crashes (for
  // example when reading `FechaTransaccion` from a signed `null`).
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw WebhookError.malformed("Webhook payload must be a JSON object");
  }

  const event = parsed as WompiWebhookPayload;

  // Check timestamp tolerance against replay attacks if FechaTransaccion is present
  if (tolerance > 0 && event.FechaTransaccion) {
    const txTime = new Date(event.FechaTransaccion).getTime();
    if (!Number.isNaN(txTime)) {
      const deltaSeconds = Math.abs(Date.now() - txTime) / 1000;
      if (deltaSeconds > tolerance) {
        throw WebhookError.expired(
          `Webhook transaction date (${event.FechaTransaccion}) is outside the ${tolerance}s tolerance window (diff: ${Math.round(deltaSeconds)}s)`
        );
      }
    }
  }

  return event;
}

export class WebhookValidator {
  private lastVerifiedPayload: string | null = null;

  constructor(private options: { secret: string; tolerance?: number | undefined }) {}

  verify(payload: string, signature: string): boolean {
    try {
      verifyWebhookSignature({
        payload,
        signature,
        secret: this.options.secret,
        tolerance: this.options.tolerance,
      });
      this.lastVerifiedPayload = payload;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Parses a webhook payload into its raw object form.
   *
   * This method never parses unverified input:
   * - pass the `signature` as the second argument to verify and parse in one
   *   step, or
   * - call `verify(payload, signature)` successfully with the exact same
   *   payload first.
   *
   * @throws {WebhookError} with code `WEBHOOK_INVALID_SIGNATURE` when the
   * payload cannot be tied to a successful verification.
   */
  parseEvent(payload: string, signature?: string): WompiWebhookPayload {
    if (typeof signature === "string" && signature.length > 0) {
      const verified = verifyWebhookSignature({
        payload,
        signature,
        secret: this.options.secret,
        tolerance: this.options.tolerance,
      });
      this.lastVerifiedPayload = payload;
      return verified;
    }

    if (this.lastVerifiedPayload === null || payload !== this.lastVerifiedPayload) {
      throw WebhookError.invalidSignature(
        "parseEvent() refuses to parse an unverified payload: call verify(payload, signature) first or pass the signature as the second argument"
      );
    }

    return JSON.parse(payload) as WompiWebhookPayload;
  }
}
