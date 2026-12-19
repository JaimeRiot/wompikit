import { randomUUID } from "node:crypto";
import type { TipoDte } from "./types.js";

/**
 * Generates the official 31-character DTE Control Number according to Hacienda El Salvador.
 * Format: DTE-{tipoDte}-{casaMatriz 4 chars}{puntoVenta 4 chars}-{correlativo 15 digits}
 * Example: DTE-01-M001P001-000000000000001
 */
export function generateControlNumber(
  tipoDte: TipoDte,
  casaMatriz = "M001",
  puntoVenta = "P001",
  correlativo: number | bigint = 1
): string {
  const cleanCasaMatriz = casaMatriz.padStart(4, "0").slice(-4).toUpperCase();
  const cleanPuntoVenta = puntoVenta.padStart(4, "0").slice(-4).toUpperCase();
  const cleanCorrelativo = String(correlativo).padStart(15, "0").slice(-15);

  const controlNumber = `DTE-${tipoDte}-${cleanCasaMatriz}${cleanPuntoVenta}-${cleanCorrelativo}`;

  if (controlNumber.length !== 31) {
    throw new Error(
      `Control number must be exactly 31 characters, generated: "${controlNumber}" (${controlNumber.length})`
    );
  }

  return controlNumber;
}

/**
 * Generates the official 36-character Generation Code (UUID v4 in uppercase) for Hacienda El Salvador.
 * Example: A1B2C3D4-E5F6-47A8-9B0C-1D2E3F4A5B6C
 */
export function generateGenerationCode(): string {
  return randomUUID().toUpperCase();
}

/**
 * Validates whether a string matches the official DTE control number structure.
 */
export function isValidControlNumber(controlNumber: string): boolean {
  if (typeof controlNumber !== "string" || controlNumber.length !== 31) {
    return false;
  }
  const regex = /^DTE-(01|03|11|14)-[A-Z0-9]{8}-\d{15}$/;
  return regex.test(controlNumber);
}
