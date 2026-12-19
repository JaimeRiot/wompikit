/**
 * Types for Wompi Business and Tap on Phone Management (/Aplicativo, /Cuenta/{idAplicativo}/TapOnPhone).
 */

/**
 * Installment options declared by Wompi's `CantidadCuotas` enum.
 */
export type CantidadCuotas = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 18 | 24 | 36;

/**
 * Mirrors Wompi's `CuotasOutputDto`.
 */
export interface CuotasOutputDto {
  cantidadCuotas: CantidadCuotas;
  tasa: number;
}

/**
 * Mirrors Wompi's `TapOnPhoneVo`.
 */
export interface TapOnPhoneVo {
  usuarioEnrolo: string | null;
  fechaEnrolamiento: string;
  deviceId: string | null;
  retailerId: string | null;
  terminalId: string | null;
}

/**
 * Mirrors Wompi's `AplicativoOutputDto` (GET /Aplicativo, GET /Aplicativo/{idAplicativo}).
 */
export interface Business {
  idAplicativo: string | null;
  clientIdApi: string | null;
  clientSecret: string | null;
  numeroCuenta: string | null;
  nombre: string | null;
  urlAplicativo: string | null;
  estaProductivo: boolean;
  urlLogo: string | null;
  aplicaPagoConPuntos: boolean;
  aplicaPagoConBitcoin: boolean;
  aplicaPagoConQuickPay: boolean;
  cuotasDisponibles: CuotasOutputDto[] | null;
  tapOnPhone: TapOnPhoneVo;
}

/**
 * Mirrors Wompi's `EnrolarInputDTO` (POST /Cuenta/{idAplicativo}/TapOnPhone).
 */
export interface RegisterTapOnPhoneInput {
  deviceId: string;
}
