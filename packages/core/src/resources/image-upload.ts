import type { PaymentLinkImageSource } from "@wompikit/types";
import { WompiError } from "../errors.js";

/**
 * Default multipart field name used by Wompi's image endpoints.
 *
 * The OpenAPI spec declares `multipart/form-data` with a binary `imagen` part
 * for both `POST /EnlacePago/{id}/imagen` and
 * `POST /EnlacePagoRecurrente/{id}/imagen`.
 */
export const IMAGE_FORM_FIELD = "imagen";

/**
 * Decodes a base64 string (optionally a `data:` URL) into raw bytes.
 *
 * `atob` is available in browsers and in Node >= 16, which are the runtimes the
 * SDK targets; anything else must pass a `Blob`/`Uint8Array` instead.
 */
function decodeBase64(base64: string): Uint8Array<ArrayBuffer> {
  const normalized = base64.replace(/^data:[^;]*;base64,/, "").replace(/\s+/g, "");
  if (normalized.length === 0) {
    throw WompiError.validation("image base64 string is empty");
  }
  if (typeof atob !== "function") {
    throw WompiError.validation(
      "This runtime has no global atob(): pass the image as a Blob, Uint8Array or ArrayBuffer instead of a base64 string"
    );
  }

  let binary: string;
  try {
    binary = atob(normalized);
  } catch (cause) {
    throw WompiError.validation("image is not a valid base64 string", cause);
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/**
 * Builds the `multipart/form-data` body Wompi expects for its image endpoints.
 *
 * Wompi's spec declares a binary `imagen` part, not the JSON
 * `{ imagenBase64 }` payload the SDK used to send. Strings are decoded from
 * base64 so existing callers keep working, but the wire format is always
 * multipart now.
 *
 * @param source - Image bytes (`Blob`/`File`, `Uint8Array`, `ArrayBuffer`) or a
 *   base64 string.
 * @param fieldName - Multipart field name. Defaults to `imagen`.
 */
export function imageSourceToFormData(
  source: PaymentLinkImageSource,
  fieldName: string = IMAGE_FORM_FIELD
): FormData {
  if (source === null || source === undefined) {
    throw WompiError.validation("image is required");
  }

  const formData = new FormData();

  if (typeof source === "string") {
    formData.append(fieldName, new Blob([decodeBase64(source)]), fieldName);
    return formData;
  }

  if (typeof Blob !== "undefined" && source instanceof Blob) {
    if (source.size === 0) {
      throw WompiError.validation("image is empty");
    }
    formData.append(fieldName, source);
    return formData;
  }

  if (source instanceof ArrayBuffer) {
    if (source.byteLength === 0) {
      throw WompiError.validation("image is empty");
    }
    formData.append(fieldName, new Blob([source]), fieldName);
    return formData;
  }

  if (ArrayBuffer.isView(source)) {
    if (source.byteLength === 0) {
      throw WompiError.validation("image is empty");
    }
    const bytes = new Uint8Array(
      source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) as ArrayBuffer
    );
    formData.append(fieldName, new Blob([bytes]), fieldName);
    return formData;
  }

  throw WompiError.validation("image must be a Blob, Uint8Array, ArrayBuffer or a base64 string");
}
