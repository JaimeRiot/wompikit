/**
 * Common types and primitives across WompiKit.
 */

export type WompiRegion = "sv" | "gt" | "pa";

/**
 * Query parameters accepted by the SDK list helpers. They map to Wompi's
 * `PaginaActual` / `CantidadPorPagina` query strings.
 */
export interface PaginationParams {
  page?: number | undefined;
  pageSize?: number | undefined;
}

/**
 * Mirrors Wompi's `PagedList` wrapper returned by every paginated endpoint.
 */
export interface PagedResult<T> {
  paginaActual: number;
  cantidadPorPagina: number;
  totalDeElementos: number;
  resultado: T[] | null;
  totalPaginas: number;
}

export interface RequestOptions {
  /**
   * Unique idempotency key to prevent double processing of write operations.
   */
  idempotencyKey?: string | undefined;
  /**
   * AbortSignal for network cancellation / timeouts.
   */
  signal?: AbortSignal | undefined;
  /**
   * Custom request headers.
   */
  headers?: Record<string, string> | undefined;
}
