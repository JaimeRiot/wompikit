import {
  WompiErrorCode,
  type WompiErrorCode as WompiErrorCodeType,
  type WompiErrorDetails,
} from "@wompikit/types";

export { WompiErrorCode };

/**
 * Standard WompiError thrown across all WompiKit SDK operations.
 */
export class WompiError extends Error {
  readonly code: WompiErrorCodeType;
  readonly statusCode?: number;
  readonly retriable: boolean;
  readonly messageLocalized?: string;
  readonly docs?: string;
  override readonly cause?: unknown;

  constructor(details: WompiErrorDetails) {
    super(details.message);
    this.name = "WompiError";
    this.code = details.code;
    this.retriable = details.retriable;
    if (details.statusCode !== undefined) {
      this.statusCode = details.statusCode;
    }
    if (details.messageLocalized !== undefined) {
      this.messageLocalized = details.messageLocalized;
    }
    if (details.docs !== undefined) {
      this.docs = details.docs;
    }
    if (details.cause !== undefined) {
      this.cause = details.cause;
    }

    // Maintain proper prototype chain
    Object.setPrototypeOf(this, WompiError.prototype);
  }

  static validation(message: string, cause?: unknown): WompiError {
    return new WompiError({
      code: WompiErrorCode.VALIDATION_ERROR,
      retriable: false,
      message,
      messageLocalized: `Error de validación: ${message}`,
      docs: "https://wompikit.dev/guides/validation",
      cause,
    });
  }

  /**
   * Builds an `AUTH_FAILED` error. `statusCode` defaults to `401` but callers
   * should pass the real status of the OAuth token endpoint: Wompi answers
   * `400` (not `401`) for malformed credentials, and the actual status is what
   * makes the failure diagnosable.
   */
  static authFailed(message: string, cause?: unknown, statusCode = 401): WompiError {
    return new WompiError({
      code: WompiErrorCode.AUTH_FAILED,
      statusCode,
      retriable: true,
      message,
      messageLocalized: `Fallo de autenticación OAuth2 con Wompi: ${message}`,
      docs: "https://wompikit.dev/guides/authentication",
      cause,
    });
  }

  /**
   * Builds a `CONFIG_INVALID` error for a region whose Wompi hosts are not
   * reachable (see `getRegionEndpoints`).
   */
  static unsupportedRegion(message: string): WompiError {
    return new WompiError({
      code: WompiErrorCode.CONFIG_INVALID,
      retriable: false,
      message,
      messageLocalized: `Región de Wompi no soportada: ${message}`,
      docs: "https://wompikit.dev/guides/authentication#regions",
    });
  }

  static network(message: string, cause?: unknown): WompiError {
    return new WompiError({
      code: WompiErrorCode.NETWORK_ERROR,
      retriable: true,
      message,
      messageLocalized: `Fallo de conectividad de red con Wompi: ${message}`,
      docs: "https://wompikit.dev/guides/troubleshooting#network",
      cause,
    });
  }

  static rateLimited(message = "Rate limit exceeded (HTTP 429)"): WompiError {
    return new WompiError({
      code: WompiErrorCode.RATE_LIMITED,
      statusCode: 429,
      retriable: true,
      message,
      messageLocalized: "Límite de peticiones excedido en Wompi (HTTP 429).",
      docs: "https://wompikit.dev/guides/troubleshooting#rate-limit",
    });
  }

  static fromHttpResponse(status: number, responseBody: unknown, cause?: unknown): WompiError {
    const rawMsg =
      typeof responseBody === "object" && responseBody !== null
        ? JSON.stringify(responseBody)
        : String(responseBody || `HTTP ${status}`);

    if (status === 401) {
      return WompiError.authFailed(`Unauthorized: ${rawMsg}`, cause);
    }
    if (status === 429) {
      return WompiError.rateLimited(rawMsg);
    }
    if (status >= 500) {
      return new WompiError({
        code: WompiErrorCode.SERVER_ERROR,
        statusCode: status,
        retriable: true,
        message: `Wompi server error (${status}): ${rawMsg}`,
        messageLocalized: `Error en servidores de Wompi (${status}): ${rawMsg}`,
        cause,
      });
    }

    return new WompiError({
      code: WompiErrorCode.BAD_REQUEST,
      statusCode: status,
      retriable: false,
      message: `Wompi bad request (${status}): ${rawMsg}`,
      messageLocalized: `Petición no válida a Wompi (${status}): ${rawMsg}`,
      cause,
    });
  }
}
