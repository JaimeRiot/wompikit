export type WebhookErrorCode =
  | "WEBHOOK_INVALID_SIGNATURE"
  | "WEBHOOK_EXPIRED"
  | "WEBHOOK_MALFORMED"
  | "REDIRECT_INVALID_HASH"
  | "REDIRECT_MALFORMED";

export class WebhookError extends Error {
  readonly code: WebhookErrorCode;
  readonly statusCode: number;

  constructor(code: WebhookErrorCode, message: string) {
    super(message);
    this.name = "WebhookError";
    this.code = code;
    this.statusCode = 400;
    Object.setPrototypeOf(this, WebhookError.prototype);
  }

  static invalidSignature(message = "Invalid HMAC webhook signature"): WebhookError {
    return new WebhookError("WEBHOOK_INVALID_SIGNATURE", message);
  }

  static expired(
    message = "Webhook timestamp is outside tolerance window (replay protection)"
  ): WebhookError {
    return new WebhookError("WEBHOOK_EXPIRED", message);
  }

  static malformed(message = "Malformed webhook payload"): WebhookError {
    return new WebhookError("WEBHOOK_MALFORMED", message);
  }

  /** The `hash` parameter of a Wompi redirect URL does not match. */
  static redirectInvalidHash(
    message = "Invalid Wompi redirect hash: the redirect parameters were tampered with or the secret is wrong"
  ): WebhookError {
    return new WebhookError("REDIRECT_INVALID_HASH", message);
  }

  /** A redirect URL could not be read (missing URL/params or missing secret). */
  static redirectMalformed(message = "Malformed Wompi redirect URL"): WebhookError {
    return new WebhookError("REDIRECT_MALFORMED", message);
  }
}
