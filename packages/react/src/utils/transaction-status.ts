import type {
  ResultadoTransaccion,
  ResultadoTransaccionApi,
  ResultadoTransaccionCode,
} from "@wompikit/types";

/**
 * Maps the numeric `ResultadoTransaccion` code to the string status used across
 * the UI. Wompi documents the values as `0` = ExitosaAprobada,
 * `1` = ExitosaDeclinada, `2` = Fallida; anything else (or missing) is treated
 * as still pending.
 */
const RESULTADO_POR_CODIGO: Record<ResultadoTransaccionCode, ResultadoTransaccion> = {
  0: "ExitosaAprobada",
  1: "ExitosaDeclinada",
  2: "Fallida",
};

export function resultadoTransaccionFromCode(code: ResultadoTransaccionCode): ResultadoTransaccion {
  return RESULTADO_POR_CODIGO[code] ?? "Pendiente";
}

/**
 * Normalizes the `resultadoTransaccion` field returned by the REST API.
 *
 * The OpenAPI spec declares it as the numeric `ResultadoTransaccion` enum, but
 * the live API serializes it as a string (observed on
 * `GET /TransaccionCompra/{id}`: `"ExitosaAprobada"`), so both representations
 * are accepted here.
 */
export function normalizeResultadoTransaccion(
  value: ResultadoTransaccionApi
): ResultadoTransaccion {
  return typeof value === "string" ? value : resultadoTransaccionFromCode(value);
}
