import type { Business } from "./business.js";

/**
 * Types for Wompi Account and Regional ISO Information (/Cuenta, /api/Regiones).
 */

/**
 * Numeric `TipoPersoneria` enum declared by the Wompi OpenAPI spec.
 */
export type TipoPersoneriaCode = 0 | 1;

/**
 * Mirrors Wompi's `ActualizarDireccionInput` (PUT /Cuenta/{id}/Direccion).
 */
export interface UpdateAddressInput {
  idDepartamento: number;
  idMunicipio: number;
  urbanizacion: string;
  calle: string;
  local: string;
}

/**
 * Mirrors Wompi's `CuentaOutputDto` (GET /Cuenta, PUT /Cuenta/{id}/Direccion).
 */
export interface CuentaOutputDto {
  idCuenta: string | null;
  emailLogin: string | null;
  tipoPersoneria: TipoPersoneriaCode;
  nit: string | null;
  nombreCompletoContacto: string | null;
  nombreCuenta: string | null;
  nombreComercial: string | null;
  razonSocial: string | null;
  fechaRegistro: string;
  actividadEconomica: string | null;
  direccion: string | null;
  urbanizacion: string | null;
  calle: string | null;
  local: string | null;
  aplicativos: Business[] | null;
}

export interface IsoRegion {
  codigoIso: string;
  nombre: string;
  ciudades: string[];
}
