export type CardBrand = "visa" | "mastercard" | "amex" | "discover" | "unknown";

export interface CardBrandInfo {
  brand: CardBrand;
  displayName: string;
  lengths: number[];
  cvvLength: number;
  formatPattern: number[];
}

export const CARD_BRANDS: Record<CardBrand, CardBrandInfo> = {
  visa: {
    brand: "visa",
    displayName: "Visa",
    lengths: [16, 19],
    cvvLength: 3,
    formatPattern: [4, 4, 4, 4],
  },
  mastercard: {
    brand: "mastercard",
    displayName: "Mastercard",
    lengths: [16],
    cvvLength: 3,
    formatPattern: [4, 4, 4, 4],
  },
  amex: {
    brand: "amex",
    displayName: "American Express",
    lengths: [15],
    cvvLength: 4,
    formatPattern: [4, 6, 5],
  },
  discover: {
    brand: "discover",
    displayName: "Discover",
    lengths: [16],
    cvvLength: 3,
    formatPattern: [4, 4, 4, 4],
  },
  unknown: {
    brand: "unknown",
    displayName: "Tarjeta de Crédito / Débito",
    lengths: [16],
    cvvLength: 3,
    formatPattern: [4, 4, 4, 4],
  },
};

/**
 * Detects card brand based on Bank Identification Number (BIN / IIN).
 */
export function detectCardBrand(cardNumber: string): CardBrandInfo {
  const sanitized = cardNumber.replace(/\D/g, "");

  if (/^4/.test(sanitized)) {
    return CARD_BRANDS.visa;
  }
  if (/^(5[1-5]|2[2-7])/.test(sanitized)) {
    return CARD_BRANDS.mastercard;
  }
  if (/^3[47]/.test(sanitized)) {
    return CARD_BRANDS.amex;
  }
  if (/^(6011|65|64[4-9]|622)/.test(sanitized)) {
    return CARD_BRANDS.discover;
  }

  return CARD_BRANDS.unknown;
}
