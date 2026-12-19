import type { DailyStats, DailyStatsParams, RequestOptions } from "@wompikit/types";
import type { HttpClient } from "../http.js";

export class StatisticsResource {
  constructor(private readonly http: HttpClient) {}

  async daily(params?: DailyStatsParams, opts?: RequestOptions): Promise<DailyStats> {
    return this.http.request<DailyStats>("GET", "/TransaccionCompra/estadistica/diaria", {
      query: {
        fechaInicio: params?.fechaInicio,
        fechaFin: params?.fechaFin,
      },
      options: opts,
    });
  }
}
