/**
 * Canonical monetary utilities for WompiKit.
 * Enforces integer arithmetic (cents) to avoid IEEE 754 floating point imprecision.
 */

/**
 * Converts a decimal dollar amount to integer cents safely.
 * e.g., 29.99 -> 2999
 */
export function toCents(decimalAmount: number): number {
  if (typeof decimalAmount !== "number" || Number.isNaN(decimalAmount)) {
    throw new TypeError(`Invalid decimal amount: ${decimalAmount}`);
  }
  return Math.round((decimalAmount + Number.EPSILON) * 100);
}

/**
 * Converts integer cents to a decimal dollar amount safely.
 * e.g., 2999 -> 29.99
 */
export function toDecimal(cents: number): number {
  if (!Number.isInteger(cents)) {
    throw new TypeError(`Expected integer cents, received: ${cents}`);
  }
  return Number((cents / 100).toFixed(2));
}

/**
 * Formats integer cents into a localized currency string.
 */
export function formatMoney(cents: number, currency = "USD", locale = "es-SV"): string {
  const decimalValue = toDecimal(cents);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(decimalValue);
}
