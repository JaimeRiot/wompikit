import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  getEncryptionKey,
  isEncryptedValue,
} from "../src/utils/encryption.js";

describe("Credential encryption at rest (AES-256-GCM)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("round-trips a credential through encryptSecret/decryptSecret", () => {
    const plaintext = "sec_wompi_live_998877665544";
    const encrypted = encryptSecret(plaintext);

    expect(encrypted).not.toContain(plaintext);
    expect(isEncryptedValue(encrypted)).toBe(true);
    expect(encrypted.startsWith("enc:v1:")).toBe(true);
    expect(decryptSecret(encrypted)).toBe(plaintext);
  });

  it("uses a random nonce so identical secrets produce different ciphertexts", () => {
    expect(encryptSecret("same-value")).not.toBe(encryptSecret("same-value"));
  });

  it("fails fast when WOMPIKIT_ENCRYPTION_KEY is missing", () => {
    vi.stubEnv("WOMPIKIT_ENCRYPTION_KEY", "");

    expect(() => getEncryptionKey()).toThrow(/WOMPIKIT_ENCRYPTION_KEY is required/);
    expect(() => encryptSecret("value")).toThrow(/WOMPIKIT_ENCRYPTION_KEY is required/);
  });

  it("rejects a key that is not 32 bytes", () => {
    vi.stubEnv("WOMPIKIT_ENCRYPTION_KEY", "too-short-to-be-a-256-bit-key");

    expect(() => getEncryptionKey()).toThrow(/32 bytes/);
  });

  it("reads legacy plaintext rows tolerantly and reports them", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(decryptSecret("legacy-plaintext-secret", "secretKey for credential cred_legacy")).toBe(
      "legacy-plaintext-secret"
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("stored in plaintext"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("cred_legacy"));
  });

  it("rejects a tampered payload", () => {
    const encrypted = encryptSecret("secret-to-tamper");
    const tampered = `${encrypted.slice(0, -4)}AAAA`;

    expect(() => decryptSecret(tampered)).toThrow(/Unable to decrypt/);
  });

  it("rejects a malformed encrypted payload", () => {
    expect(() => decryptSecret("enc:v1:only-two:parts")).toThrow(/Malformed/);
  });
});
