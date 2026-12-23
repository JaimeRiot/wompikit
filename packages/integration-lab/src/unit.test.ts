import { describe, expect, it } from "vitest";
import { LAB_ENDPOINTS, SCENARIO_CATALOG, SCENARIO_NAMES } from "./contracts.js";
import { fromCents, MoneyValidationError, toCents } from "./money.js";
import { redactSensitive } from "./redact.js";
import { createRng } from "./rng.js";

describe("money helpers", () => {
  it("converts USD amounts to integer cents without float drift", () => {
    expect(toCents(2.5)).toBe(250);
    expect(toCents(0.01)).toBe(1);
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(fromCents(250)).toBe(2.5);
    expect(fromCents(1999)).toBe(19.99);
  });

  it("rejects invalid amounts", () => {
    expect(() => toCents(0)).toThrow(MoneyValidationError);
    expect(() => toCents(-1)).toThrow(MoneyValidationError);
    expect(() => toCents(2.555)).toThrow(/two decimal places/);
    expect(() => toCents(Number.NaN)).toThrow(/finite/);
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(/finite/);
  });
});

describe("deterministic RNG", () => {
  it("produces the same sequence for the same seed and can resume from state", () => {
    const a = createRng(42);
    const b = createRng(42);
    const first = [a.int(1, 1000), a.hex(8), a.digits(6)];
    const second = [b.int(1, 1000), b.hex(8), b.digits(6)];
    expect(first).toEqual(second);

    const state = a.getState();
    const nextA = a.hex(16);
    const resumed = createRng(999);
    resumed.setState(state);
    expect(resumed.hex(16)).toBe(nextA);
  });
});

describe("sensitive data redaction", () => {
  it("redacts card data, secrets and tokens recursively", () => {
    const input = {
      nombreProducto: "Producto",
      monto: 2.5,
      client_secret: "demo_secret",
      tarjetaCreditoDebido: {
        numeroTarjeta: "4111111111111111",
        cvv: "123",
      },
      nested: {
        access_token: "lab_tok_abc",
        cvv: "999",
        safe: "ok",
      },
      list: [{ numeroTarjeta: "5555555555554444" }],
    };
    const output = redactSensitive(input) as Record<string, unknown>;
    expect(output.nombreProducto).toBe("Producto");
    expect(output.monto).toBe(2.5);
    expect(output.client_secret).toBe("[REDACTED]");
    expect(output.tarjetaCreditoDebido).toBe("[REDACTED]");
    expect(output.nested).toEqual({
      access_token: "[REDACTED]",
      cvv: "[REDACTED]",
      safe: "ok",
    });
    expect(output.list).toEqual([{ numeroTarjeta: "[REDACTED]" }]);
    expect(JSON.stringify(output)).not.toContain("4111111111111111");
  });

  it("handles circular references", () => {
    const value: Record<string, unknown> = { ok: true };
    value.self = value;
    expect(redactSensitive(value)).toEqual({ ok: true, self: "[CIRCULAR]" });
  });
});

describe("contract metadata", () => {
  it("documents every scenario with a default target", () => {
    for (const name of SCENARIO_NAMES) {
      const entry = SCENARIO_CATALOG[name];
      expect(entry.name).toBe(name);
      expect(entry.description.length).toBeGreaterThan(10);
      expect(entry.defaultWhen.path).toBeTruthy();
    }
  });

  it("labels every endpoint with a fidelity level", () => {
    const allowed = new Set(["verified", "spec-based", "approximate", "synthetic"]);
    expect(LAB_ENDPOINTS.length).toBeGreaterThan(0);
    for (const endpoint of LAB_ENDPOINTS) {
      expect(allowed.has(endpoint.fidelity)).toBe(true);
    }
  });
});
