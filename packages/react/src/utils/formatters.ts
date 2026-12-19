import { detectCardBrand } from "./card-brands.js";

/**
 * Strips all non-digit characters.
 */
export function sanitizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Formats a card number string into space-separated chunks.
 */
export function formatCardNumber(value: string): string {
  const digits = sanitizeDigits(value);
  const brand = detectCardBrand(digits);

  if (brand.brand === "amex") {
    // 4 - 6 - 5
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4, 10);
    const p3 = digits.slice(10, 15);
    return [p1, p2, p3].filter(Boolean).join(" ");
  }

  // Default 4 - 4 - 4 - 4
  const chunks: string[] = [];
  for (let i = 0; i < digits.length && i < 19; i += 4) {
    chunks.push(digits.slice(i, i + 4));
  }
  return chunks.join(" ");
}

/**
 * Formats an expiration date string into MM/YY.
 */
export function formatExpiry(value: string): string {
  const digits = sanitizeDigits(value).slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/**
 * Validates expiration date values (MM must be 01-12, date must not be in past).
 */
export function validateExpiry(expiryStr: string): {
  isValid: boolean;
  month?: number;
  year?: number;
} {
  const sanitized = sanitizeDigits(expiryStr);
  if (sanitized.length < 4) {
    return { isValid: false };
  }

  const monthStr = sanitized.slice(0, 2);
  const yearStr = sanitized.slice(2, 4);

  const month = Number.parseInt(monthStr, 10);
  const shortYear = Number.parseInt(yearStr, 10);

  if (Number.isNaN(month) || Number.isNaN(shortYear)) {
    return { isValid: false };
  }

  if (month < 1 || month > 12) {
    return { isValid: false };
  }

  const fullYear = 2000 + shortYear;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-indexed

  if (fullYear < currentYear || (fullYear === currentYear && month < currentMonth)) {
    return { isValid: false, month, year: fullYear };
  }

  return { isValid: true, month, year: fullYear };
}
