import type { IsoRegion, RequestOptions } from "@wompikit/types";
import type { HttpClient } from "../http.js";

export class IsoRegionsResource {
  constructor(private readonly http: HttpClient) {}

  async list(opts?: RequestOptions): Promise<IsoRegion[]> {
    return this.http.request<IsoRegion[]>("GET", "/api/Regiones", { options: opts });
  }
}
