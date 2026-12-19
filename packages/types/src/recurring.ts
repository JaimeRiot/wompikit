/**
 * Types for Wompi Recurring Payment Links (/EnlacePagoRecurrente).
 */

/**
 * Body of `POST /EnlacePagoRecurrente` (`CrearEnlacePagoRecurrenteDto`).
 *
 * `monto` is the amount charged to every subscription, expressed in **US
 * dollars** (the API works in dollars, not cents). Wompi ignores unknown JSON
 * fields, so the legacy `precio` (cents) and `nombreProducto` keys were
 * silently dropped and the link was created without a usable amount.
 *
 * The spec requires `nombre` (max 200 chars), `monto` and `diaDePago` (1-31).
 * `idAplicativo` and `descripcionProducto` are optional.
 */
export interface CreateRecurringLinkInput {
  nombre: string;
  monto: number;
  diaDePago: number; // Day of the month for the recurring charge
  idAplicativo?: string | null;
  descripcionProducto?: string | null;
}

/**
 * Body of `PUT /EnlacePagoRecurrente/{id}` (`EditarEnlacePagoRecurrenteDto`).
 *
 * `nombre` and `monto` are **required**: the spec declares both and the live
 * API enforces it — a partial body such as `{ monto: 2.0 }` answers `400`
 * with "El nombre es un dato requerido." (verified 2026-09-27).
 * `diaDePago`, `idAplicativo` and `descripcionProducto` are optional.
 */
export interface UpdateRecurringLinkInput {
  nombre: string;
  monto: number;
  diaDePago?: number | null;
  idAplicativo?: string | null;
  descripcionProducto?: string | null;
}

/**
 * Mirrors Wompi's `CrearEnlacePagoRecurrenteOutputDto` (POST /EnlacePagoRecurrente).
 */
export interface CreateRecurringLinkOutput {
  idEnlace: string | null;
  urlEnlaceLargo: string | null;
  urlEnlace: string | null;
  estaProductivo: boolean;
  urlQrCodeEnlace: string | null;
}

/**
 * Numeric `EstadoSuscripcion` enum declared by the Wompi OpenAPI spec.
 */
export type SubscriptionStateCode = 0 | 1 | 2 | 3 | 4;

/**
 * Mirrors Wompi's `SuscripcionEnlacePagoRecurrenteOutputDto`
 * (GET /EnlacePagoRecurrente/{id}/suscripciones).
 */
export interface SubscriptionOutput {
  id: string | null;
  fechaCreacion: string;
  alias: string | null;
  monto: number | null;
  pagosRealizados: number;
  estado: SubscriptionStateCode;
  idSuscriptor: string | null;
  nombreSuscriptor: string | null;
  fechaInicio: string;
  diaPago: number;
}

/**
 * Mirrors Wompi's `EnlacesPagoRecurrenteOutput`, returned by
 * POST /EnlacePagoRecurrente/{id} (deactivate).
 */
export interface RecurringLinkOutput {
  id: string | null;
  nombre: string | null;
  idAplicativo: string | null;
  monto: number;
  descripcionProducto: string | null;
  diaDePago: number;
  estaActivo: boolean;
  urlCortaSuscribirse: string | null;
  urlLargaSuscribirse: string | null;
  urlImagenPrincipal: string | null;
  urlSuscribirseQr: string | null;
  fechaCreacion: string;
}
