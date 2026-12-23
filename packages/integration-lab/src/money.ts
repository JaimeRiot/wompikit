/**
 * USD money helpers. Amounts are validated as USD values with at most two
 * decimal places and stored internally as integer cents to avoid floating
 * point drift; they are serialized back to dollars at the API boundary.
 */
export class MoneyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyValidationError";
  }
}

const MAX_CENTS = 1_000_000_000_00; // 1,000,000,000.00 USD

export function toCents(amount: number): number {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    throw new MoneyValidationError("monto must be a finite number in USD");
  }
  const scaled = amount * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new MoneyValidationError("monto must have at most two decimal places (USD)");
  }
  if (rounded < 1) {
    throw new MoneyValidationError("monto must be at least 0.01 USD");
  }
  if (rounded > MAX_CENTS) {
    throw new MoneyValidationError("monto exceeds the maximum supported by the lab (USD)");
  }
  return rounded;
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)} USD`;
}
