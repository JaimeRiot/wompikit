import { describe, expect, it } from "vitest";
import { createPortalSession, UnsafeReturnUrlError, verifyPortalSession } from "../src/portal.js";

describe("Customer Portal Session Engine", () => {
  const secret = "super-secret-billing-key-12345";
  const customerId = "cus_portal_test_99";
  const returnUrl = "https://myapp.com/dashboard/billing";

  it("creates a signed portal session with secure token and URL", () => {
    const session = createPortalSession({
      customerId,
      secret,
      returnUrl,
      baseUrl: "https://billing.myapp.com",
      expiresInMinutes: 30,
    });

    expect(session.customerId).toBe(customerId);
    expect(session.token).toContain(".");
    expect(session.url).toContain("https://billing.myapp.com/portal?token=");
    expect(session.url).toContain(encodeURIComponent(returnUrl));
  });

  it("verifies a valid portal session token successfully", () => {
    const session = createPortalSession({
      customerId,
      secret,
      returnUrl,
    });

    const verification = verifyPortalSession(session.token, secret);
    expect(verification.valid).toBe(true);
    if (verification.valid) {
      expect(verification.payload.customerId).toBe(customerId);
      expect(verification.payload.sessionId).toBe(session.id);
    }
  });

  it("rejects token signed with a different secret", () => {
    const session = createPortalSession({
      customerId,
      secret,
      returnUrl,
    });

    const verification = verifyPortalSession(session.token, "wrong-secret-key");
    expect(verification.valid).toBe(false);
    if (!verification.valid) {
      expect(verification.error).toBe("Invalid token signature");
    }
  });

  it("rejects expired token", () => {
    const session = createPortalSession({
      customerId,
      secret,
      returnUrl,
      expiresInMinutes: -5, // expired in the past
    });

    const verification = verifyPortalSession(session.token, secret);
    expect(verification.valid).toBe(false);
    if (!verification.valid) {
      expect(verification.error).toBe("Portal session has expired");
    }
  });

  it("rejects unsafe returnUrl schemes (javascript:, data:, http:)", () => {
    for (const unsafeReturnUrl of [
      "javascript:alert(document.cookie)//",
      "data:text/html,<script>alert(1)</script>",
      "http://myapp.com/dashboard/billing",
      "not-a-url",
    ]) {
      expect(() => createPortalSession({ customerId, secret, returnUrl: unsafeReturnUrl })).toThrow(
        UnsafeReturnUrlError
      );
    }
  });
});
