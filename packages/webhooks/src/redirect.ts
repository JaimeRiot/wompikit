import { createHmac, timingSafeEqual } from "node:crypto";
import { WebhookError } from "./errors.js";

/**
 * Validation of Wompi's Redirect URL parameters.
 *
 * When a payment finishes, Wompi sends the payer's browser back to the
 * merchant's redirect URL with the transaction result **plus a `hash` query
 * parameter**. That hash is an HMAC-SHA256 of a specific subset of the
 * parameters, concatenated in a fixed order, keyed with the application's API
 * Secret — so the merchant can prove the result was not tampered with in
 * transit without calling the API.
 *
 * The concatenation order differs per flow
 * (`docs.wompi.sv/redirect-url/validar-parametros-url-redirect`):
 *
 * - `api` — `POST /TransaccionCompra` and friends:
 *   `idTransaccion`, `monto`, `esReal`, `formaPago`, `esAprobada`,
 *   `codigoAutorizacion`, `mensaje`
 * - `payment_link` — `EnlacePago`:
 *   `identificadorEnlaceComercio`, `idTransaccion`, `idEnlace`, `monto`
 *
 * Values are concatenated with **no separator** and absent parameters are
 * skipped, which is what the documented C# sample does. The digest is
 * lowercase hex.
 *
 * SECURITY: the HMAC key is the Wompi **API Secret**, so this must run
 * server-side. Never ship the secret to a browser to validate the redirect
 * client-side.
 */

/** Which concatenation order to use. */
export type RedirectHashVariant = "api" | "payment_link";

/** Query parameter that carries the signature. */
export const REDIRECT_HASH_PARAM = "hash";

/**
 * Parameters of a Wompi redirect URL, with the names the docs declare.
 * Missing parameters stay `null`.
 */
export interface RedirectParams {
  idTransaccion: string | null;
  monto: string | null;
  esReal: string | null;
  formaPago: string | null;
  esAprobada: string | null;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  identificadorEnlaceComercio: string | null;
  idEnlace: string | null;
  hash: string | null;
}

/** Order of the parameters Wompi signs for `POST /TransaccionCompra`. */
export const API_REDIRECT_HASH_ORDER = [
  "idTransaccion",
  "monto",
  "esReal",
  "formaPago",
  "esAprobada",
  "codigoAutorizacion",
  "mensaje",
] as const satisfies readonly (keyof RedirectParams)[];

/** Order of the parameters Wompi signs for `EnlacePago`. */
export const PAYMENT_LINK_REDIRECT_HASH_ORDER = [
  "identificadorEnlaceComercio",
  "idTransaccion",
  "idEnlace",
  "monto",
] as const satisfies readonly (keyof RedirectParams)[];

export interface VerifyRedirectHashInput {
  /** Full redirect URL (or just its query string). */
  url?: string | URL | undefined;
  /** Pre-parsed parameters, when the caller already extracted them. */
  params?: RedirectParams | undefined;
  /** Wompi API Secret of the application. */
  secret: string;
  /**
   * Force a concatenation order. Defaults to auto-detection: the
   * `payment_link` order when `identificadorEnlaceComercio`/`idEnlace` are
   * present, otherwise the `api` order.
   */
  variant?: RedirectHashVariant | undefined;
}

export interface RedirectVerificationResult {
  /** `true` only when the received hash matches the locally computed one. */
  valid: boolean;
  /** Variant that was used (explicit or auto-detected). */
  variant: RedirectHashVariant;
  params: RedirectParams;
  /** Concatenated string that was signed, in the documented order. */
  signedPayload: string;
  /** Hash computed locally with the provided secret (lowercase hex). */
  expectedHash: string;
  /** Hash received in the URL, lowercased; `null` when absent. */
  receivedHash: string | null;
  /** Why the verification failed, when `valid` is `false`. */
  reason?: string | undefined;
}

function pick(searchParams: URLSearchParams, ...names: string[]): string | null {
  for (const name of names) {
    const value = searchParams.get(name);
    if (value !== null) {
      return value;
    }
  }
  return null;
}

/**
 * Extracts the redirect parameters from a URL or a raw query string.
 *
 * Parameter names are matched in the casing the docs use, with the snake_case
 * variant some integrations forward (`id_transaccion`).
 */
export function extractRedirectParams(url: string | URL): RedirectParams {
  const search =
    typeof url === "string"
      ? new URL(url, "https://redirect.invalid").searchParams
      : url.searchParams;

  return {
    idTransaccion: pick(search, "idTransaccion", "IdTransaccion", "id_transaccion"),
    monto: pick(search, "monto", "Monto"),
    esReal: pick(search, "esReal", "EsReal"),
    formaPago: pick(search, "formaPago", "FormaPago"),
    esAprobada: pick(search, "esAprobada", "EsAprobada"),
    codigoAutorizacion: pick(search, "codigoAutorizacion", "CodigoAutorizacion"),
    mensaje: pick(search, "mensaje", "Mensaje"),
    identificadorEnlaceComercio: pick(
      search,
      "identificadorEnlaceComercio",
      "IdentificadorEnlaceComercio"
    ),
    idEnlace: pick(search, "idEnlace", "IdEnlace"),
    hash: pick(search, REDIRECT_HASH_PARAM, "Hash"),
  };
}

/**
 * Picks the concatenation order for a set of parameters.
 *
 * A redirect that carries `identificadorEnlaceComercio` or `idEnlace` comes
 * from a payment link, which signs a different (and shorter) parameter list.
 */
export function detectRedirectVariant(params: RedirectParams): RedirectHashVariant {
  return params.identificadorEnlaceComercio !== null || params.idEnlace !== null
    ? "payment_link"
    : "api";
}

/**
 * Builds the string Wompi signs: the variant's parameters in the documented
 * order, concatenated with no separator, skipping the ones that are absent.
 */
export function buildRedirectHashPayload(
  params: RedirectParams,
  variant: RedirectHashVariant
): string {
  const order =
    variant === "payment_link" ? PAYMENT_LINK_REDIRECT_HASH_ORDER : API_REDIRECT_HASH_ORDER;
  return order
    .map((key) => params[key])
    .filter((value): value is string => value !== null)
    .join("");
}

/**
 * Computes the redirect hash (HMAC-SHA256, lowercase hex) with the API Secret.
 */
export function computeRedirectHash(
  params: RedirectParams,
  secret: string,
  variant?: RedirectHashVariant
): string {
  if (!secret) {
    throw WebhookError.redirectMalformed("Missing Wompi API Secret for redirect validation");
  }
  const resolvedVariant = variant ?? detectRedirectVariant(params);
  const payload = buildRedirectHashPayload(params, resolvedVariant);
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

/**
 * Verifies the `hash` parameter of a Wompi redirect URL.
 *
 * Never throws for a mismatch: inspect `valid` (and `reason`) instead. Use
 * {@link assertRedirectHash} when you want an exception.
 */
export function verifyRedirectHash(input: VerifyRedirectHashInput): RedirectVerificationResult {
  const params =
    input.params ?? (input.url !== undefined ? extractRedirectParams(input.url) : null);
  if (!params) {
    throw WebhookError.redirectMalformed("verifyRedirectHash requires either `url` or `params`");
  }

  const variant = input.variant ?? detectRedirectVariant(params);
  const signedPayload = buildRedirectHashPayload(params, variant);
  const expectedHash = computeRedirectHash(params, input.secret, variant);
  const receivedHash = params.hash === null ? null : params.hash.trim().toLowerCase();

  if (receivedHash === null) {
    return {
      valid: false,
      variant,
      params,
      signedPayload,
      expectedHash,
      receivedHash,
      reason: `The redirect URL has no \`${REDIRECT_HASH_PARAM}\` parameter to validate`,
    };
  }

  const expectedBuffer = Buffer.from(expectedHash, "utf8");
  const receivedBuffer = Buffer.from(receivedHash, "utf8");
  const valid =
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(receivedBuffer, expectedBuffer);

  if (valid) {
    return { valid, variant, params, signedPayload, expectedHash, receivedHash };
  }

  return {
    valid,
    variant,
    params,
    signedPayload,
    expectedHash,
    receivedHash,
    reason: `Redirect hash mismatch for variant "${variant}". Signed payload: "${signedPayload}". A mismatch usually means the parameters were altered, the wrong variant was assumed, or the secret is not the application's API Secret.`,
  };
}

/**
 * Verifies the redirect hash and returns its parameters, throwing a
 * `WebhookError` (`REDIRECT_INVALID_HASH`) when the signature is not valid.
 */
export function assertRedirectHash(input: VerifyRedirectHashInput): RedirectParams {
  const result = verifyRedirectHash(input);
  if (!result.valid) {
    throw WebhookError.redirectInvalidHash(result.reason ?? "Invalid redirect hash");
  }
  return result.params;
}
