export const CENTRAL_AMERICA_COUNTRY_CODES = [
  "503", // El Salvador
  "502", // Guatemala
  "507", // Panamá
  "504", // Honduras
  "505", // Nicaragua
  "506", // Costa Rica
] as const;

export type CentralAmericaCountryCode = (typeof CENTRAL_AMERICA_COUNTRY_CODES)[number];

export function normalizeCentralAmericanPhone(
  rawPhone: string,
  defaultCountryCode: CentralAmericaCountryCode = "503"
): string | null {
  if (!rawPhone || typeof rawPhone !== "string") return null;

  // Strip all non-numeric characters except leading +
  let cleaned = rawPhone.trim().replace(/[^\d+]/g, "");

  // Convert 00 prefix to +
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  // If starts with +, remove + to inspect digits
  const digits = cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;

  // Check if digits start with a known Central American country code
  const matchedCode = CENTRAL_AMERICA_COUNTRY_CODES.find((code) => digits.startsWith(code));

  if (matchedCode) {
    const subscriberNumber = digits.slice(matchedCode.length);
    // Standard length checks: 7 or 8 digits subscriber
    if (subscriberNumber.length >= 7 && subscriberNumber.length <= 8) {
      return `+${digits}`;
    }
  }

  // If no international code present and is 8 digits (standard CA local subscriber)
  if (digits.length === 8) {
    return `+${defaultCountryCode}${digits}`;
  }

  // If 7 digits (Panamá local landline / mobile)
  if (digits.length === 7 && defaultCountryCode === "507") {
    return `+507${digits}`;
  }

  // International standard minimum length check
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }

  return null;
}

export function isValidCentralAmericanPhone(
  phone: string,
  defaultCountryCode: CentralAmericaCountryCode = "503"
): boolean {
  return normalizeCentralAmericanPhone(phone, defaultCountryCode) !== null;
}
