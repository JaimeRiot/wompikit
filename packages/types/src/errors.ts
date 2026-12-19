/**
 * Canonical error codes across WompiKit SDK and services.
 */
export const WompiErrorCode = {
  CONFIG_INVALID: "WOMPIKIT_CONFIG_INVALID",
  AUTH_FAILED: "WOMPIKIT_AUTH_FAILED",
  NETWORK_ERROR: "WOMPIKIT_NETWORK_ERROR",
  RATE_LIMITED: "WOMPIKIT_RATE_LIMITED",
  BAD_REQUEST: "WOMPIKIT_BAD_REQUEST",
  SERVER_ERROR: "WOMPIKIT_SERVER_ERROR",
  WEBHOOK_INVALID: "WOMPIKIT_WEBHOOK_INVALID",
  IDEMPOTENCY_CONFLICT: "WOMPIKIT_IDEMPOTENCY_CONFLICT",
  NOT_SUPPORTED: "WOMPIKIT_NOT_SUPPORTED",
  VALIDATION_ERROR: "WOMPIKIT_VALIDATION_ERROR",
  UNKNOWN: "WOMPIKIT_UNKNOWN",
} as const;

export type WompiErrorCode = (typeof WompiErrorCode)[keyof typeof WompiErrorCode];

export interface WompiErrorDetails {
  code: WompiErrorCode;
  statusCode?: number;
  retriable: boolean;
  message: string;
  messageLocalized?: string;
  docs?: string;
  cause?: unknown;
}
