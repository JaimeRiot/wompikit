import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Symmetric encryption for merchant credentials at rest (Wompi API keys and
 * secret keys) using AES-256-GCM with a random 96-bit nonce per record.
 *
 * Stored format: `enc:v1:<iv-b64>:<auth-tag-b64>:<ciphertext-b64>`
 *
 * Values that do not carry the `enc:v1:` prefix are treated as legacy
 * plaintext rows: they are read tolerantly (with a warning) so existing local
 * databases keep working, and they are encrypted the next time they are saved.
 */

const ALGORITHM = "aes-256-gcm";
const PREFIX = "enc:v1:";
const IV_LENGTH = 12; // 96-bit nonce, recommended for GCM
const KEY_LENGTH = 32; // 256-bit key

/**
 * Reads and validates `WOMPIKIT_ENCRYPTION_KEY` (32 bytes encoded as 64 hex
 * characters or base64). There is no fallback: a missing or malformed key
 * throws a clear error instead of storing credentials in a broken state.
 */
export function getEncryptionKey(): Buffer {
  const raw = process.env.WOMPIKIT_ENCRYPTION_KEY;

  if (!raw || raw.trim().length === 0) {
    throw new Error(
      "WOMPIKIT_ENCRYPTION_KEY is required but not set. Generate one with: openssl rand -hex 32 (see apps/api/.env.example)."
    );
  }

  const key = parseKey(raw.trim());
  if (!key) {
    throw new Error(
      "WOMPIKIT_ENCRYPTION_KEY must be 32 bytes encoded as 64 hex characters or base64 (44 characters). Generate one with: openssl rand -hex 32"
    );
  }

  return key;
}

function parseKey(raw: string): Buffer | null {
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const base64 = Buffer.from(raw, "base64");
  if (base64.length === KEY_LENGTH) {
    return base64;
  }

  return null;
}

export function isEncryptedValue(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

/**
 * Decrypts a stored credential. Legacy plaintext values (no `enc:v1:` prefix)
 * are returned as-is and reported through `console.warn` so the operator can
 * re-save them to migrate the row.
 */
export function decryptSecret(stored: string, context = "credential"): string {
  if (!isEncryptedValue(stored)) {
    console.warn(
      `[WompiKit API] ${context} is stored in plaintext (legacy row). Re-save it to encrypt it with AES-256-GCM.`
    );
    return stored;
  }

  const [ivB64, authTagB64, ciphertextB64] = stored.slice(PREFIX.length).split(":");

  if (!ivB64 || !authTagB64 || !ciphertextB64) {
    throw new Error(`Malformed encrypted ${context}: expected "enc:v1:<iv>:<tag>:<ciphertext>".`);
  }

  const key = getEncryptionKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(authTagB64, "base64"));

  try {
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error(
      `Unable to decrypt ${context}: the payload is corrupted or WOMPIKIT_ENCRYPTION_KEY does not match the key used to encrypt it.`
    );
  }
}
