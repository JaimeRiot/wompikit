/**
 * Redacts sensitive fields before request bodies are stored in the lab
 * inspector. Card data, OAuth secrets, tokens and webhook secrets must never
 * reach logs.
 */
const REDACTED = "[REDACTED]";

const SENSITIVE_KEYS = new Set([
  "authorization",
  "access_token",
  "accesstoken",
  "refresh_token",
  "refreshtoken",
  "client_secret",
  "clientsecret",
  "secret",
  "apisecret",
  "api_secret",
  "password",
  "passwd",
  "cvv",
  "cvc",
  "numerotarjeta",
  "numero_tarjeta",
  "tokentarjeta",
  "token_tarjeta",
  "token",
  "tarjetacreditodebido",
  "tarjetacreditodebito",
  "datostarjetatokenizada",
]);

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase());
}

export function redactSensitive(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (seen.has(value)) {
    return "[CIRCULAR]";
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, seen));
  }

  const result: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveKey(key)) {
      result[key] = REDACTED;
    } else {
      result[key] = redactSensitive(nested, seen);
    }
  }
  return result;
}
