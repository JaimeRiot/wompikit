import { describe, expect, it } from "vitest";
import { MemoryAdapter } from "../src/adapters/memory.js";
import { createBilling } from "../src/billing.js";

describe("BillingEngine portal secret (fail-fast)", () => {
  it("throws when signing or verifying portal sessions without a portalSecret", () => {
    const billing = createBilling({ storage: new MemoryAdapter() });

    expect(() => billing.createPortalSession("cus_1", "https://app.example.com/billing")).toThrow(
      /portalSecret is required/
    );
    expect(() => billing.verifyPortalSession("payload.signature")).toThrow(
      /portalSecret is required/
    );
  });

  it("still signs portal sessions when a portalSecret is configured", () => {
    const billing = createBilling({
      storage: new MemoryAdapter(),
      portalSecret: "a-strong-portal-secret-with-32-chars",
    });

    const session = billing.createPortalSession("cus_1", "https://app.example.com/billing");
    expect(session.token).toContain(".");
    expect(billing.verifyPortalSession(session.token).valid).toBe(true);
  });
});
