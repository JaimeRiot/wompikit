/**
 * Types for Wompi Card Tokenization (/Tokenizacion).
 */

/**
 * Mirrors Wompi's `TokenizarTarjetaDto` (POST /Tokenizacion).
 */
export interface TokenizeCardInput {
  numeroTarjeta: string;
  cvv: string;
  mesVencimiento: number;
  anioVencimiento: number;
  nombreEnTarjeta?: string | null;
  idGrupoTarjetas?: string | null;
}

/**
 * Mirrors Wompi's `TokenizarTarjetaOutput` (POST /Tokenizacion).
 */
export interface TokenizeCardOutput {
  token: string | null;
  tarjetaEnmascarada: string | null;
}

/**
 * Mirrors the object returned by `GET /Tokenizacion` as observed against the
 * live API.
 *
 * DISCREPANCY: the OpenAPI spec declares `CreditCardTokenOutput` with the
 * English field names `tokenProvider`, `accountId`, `externalId`,
 * `dynamicFields`, `maskedCreditCardNumber` and `creationDate`. The live API
 * actually serializes the Spanish names below (verified 2026-09-27), so the
 * English shape is intentionally not modelled.
 */
export interface CardTokenOutput {
  tokenId: string | null;
  providerId: string | null;
  tarjetaEnmascarada: string | null;
  fechaCreacion: string;
}
