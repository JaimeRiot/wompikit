import { afterEach, describe, expect, it, vi } from "vitest";
import { getJwtSecret, signJwt, verifyJwt } from "../src/utils/auth.js";

const payload = {
  userId: "usr_test",
  tenantId: "tnt_test",
  email: "merchant@acme.sv",
  role: "owner",
};

describe("JWT secret configuration (fail-fast)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("signs and verifies a token with the configured secret", () => {
    const token = signJwt(payload, "1h");
    expect(verifyJwt(token)).toMatchObject(payload);
  });

  it("rejects tokens signed with a different secret", () => {
    const token = signJwt(payload, "1h");
    vi.stubEnv("JWT_SECRET", "another-test-secret-with-32-plus-characters");

    expect(verifyJwt(token)).toBeNull();
  });

  it("fails fast when JWT_SECRET is missing instead of using a default", () => {
    vi.stubEnv("JWT_SECRET", "");

    expect(() => getJwtSecret()).toThrow(/JWT_SECRET is required/);
    expect(() => signJwt(payload)).toThrow(/JWT_SECRET is required/);
    expect(() => verifyJwt("any.token.value")).toThrow(/JWT_SECRET is required/);
  });

  it("rejects a weak secret shorter than 32 characters", () => {
    vi.stubEnv("JWT_SECRET", "weak-secret");

    expect(() => getJwtSecret()).toThrow(/at least 32 characters/);
    expect(() => signJwt(payload)).toThrow(/at least 32 characters/);
  });
});
