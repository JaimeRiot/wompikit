/**
 * Types for Wompi Daily Statistics (/TransaccionCompra/estadistica/diaria).
 */

export interface DailyStatsParams {
  fechaInicio?: string; // YYYY-MM-DD
  fechaFin?: string; // YYYY-MM-DD
}

export interface DailyStats {
  montoTotalDiario: number;
  transaccionesAprobadasDelDia: number;
  transaccionesDeclinadasDelDia: number;
  fechaConsulta?: string;
}
