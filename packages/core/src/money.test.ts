import { describe, expect, it } from "vitest";
import { formatMoney, toCents, toDecimal } from "./money.js";

describe("Money Utilities", () => {
  it("converts decimal dollars to integer cents accurately", () => {
    expect(toCents(10)).toBe(1000);
    expect(toCents(29.99)).toBe(2999);
    expect(toCents(0.01)).toBe(1);
    expect(toCents(0.05)).toBe(5);
    expect(toCents(19.95)).toBe(1995);
    // Typical IEEE 754 precision issues
    expect(toCents(1.14)).toBe(114);
    expect(toCents(1.23)).toBe(123);
  });

  it("throws on invalid decimal inputs", () => {
    expect(() => toCents(Number.NaN)).toThrow(TypeError);
    // @ts-expect-error testing runtime validation
    expect(() => toCents("29.99")).toThrow(TypeError);
  });

  it("converts integer cents to decimal dollars accurately", () => {
    expect(toDecimal(1000)).toBe(10);
    expect(toDecimal(2999)).toBe(29.99);
    expect(toDecimal(1)).toBe(0.01);
    expect(toDecimal(0)).toBe(0);
  });

  it("throws when converting non-integer cents", () => {
    expect(() => toDecimal(29.99)).toThrow(TypeError);
  });

  it("formats cents into localized currency strings", () => {
    const formatted = formatMoney(2500, "USD", "en-US");
    expect(formatted).toBe("$25.00");
  });
});
