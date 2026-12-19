import { describe, expect, it } from "vitest";
import { CARD_BRANDS, detectCardBrand } from "./card-brands.js";
import { formatCardNumber, formatExpiry, validateExpiry } from "./formatters.js";
import { validateLuhn } from "./luhn.js";

describe("Card Validation & Utility Suite", () => {
  it("validateLuhn validates valid cards and rejects invalid ones", () => {
    // Valid standard test card numbers
    expect(validateLuhn("4111 1111 1111 1111")).toBe(true);
    expect(validateLuhn("4242424242424242")).toBe(true);
    expect(validateLuhn("378282246310005")).toBe(true); // Amex

    // Invalid numbers
    expect(validateLuhn("4111 1111 1111 1112")).toBe(false);
    expect(validateLuhn("12345")).toBe(false);
    expect(validateLuhn("")).toBe(false);
    expect(validateLuhn("abcd-efgh-ijkl-mnop")).toBe(false);
  });

  it("detectCardBrand identifies card networks correctly", () => {
    expect(detectCardBrand("4111111111111111").brand).toBe("visa");
    expect(detectCardBrand("5555555555555555").brand).toBe("mastercard");
    expect(detectCardBrand("2221000000000000").brand).toBe("mastercard");
    expect(detectCardBrand("378282246310005").brand).toBe("amex");
    expect(detectCardBrand("6011000000000000").brand).toBe("discover");
    expect(detectCardBrand("9999000000000000").brand).toBe("unknown");
  });

  it("formatCardNumber formats by brand groups", () => {
    // Visa / MC (4-4-4-4)
    expect(formatCardNumber("4111111111111111")).toBe("4111 1111 1111 1111");

    // Amex (4-6-5)
    expect(formatCardNumber("378282246310005")).toBe("3782 822463 10005");
  });

  it("formatExpiry formats MM/YY properly", () => {
    expect(formatExpiry("12")).toBe("12");
    expect(formatExpiry("1228")).toBe("12/28");
    expect(formatExpiry("1228999")).toBe("12/28");
  });

  it("validateExpiry validates month and future year", () => {
    expect(validateExpiry("12/28").isValid).toBe(true);
    expect(validateExpiry("12/28").month).toBe(12);
    expect(validateExpiry("12/28").year).toBe(2028);

    // Invalid month
    expect(validateExpiry("13/28").isValid).toBe(false);
    expect(validateExpiry("00/28").isValid).toBe(false);

    // Expired past year
    expect(validateExpiry("01/20").isValid).toBe(false);
  });
});
