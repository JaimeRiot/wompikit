import type { Business, RequestOptions } from "@wompikit/types";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

export class BusinessResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieves the aplicativo associated with the current credentials.
   */
  async get(opts?: RequestOptions): Promise<Business> {
    return this.http.request<Business>("GET", "/Aplicativo", { options: opts });
  }

  /**
   * Retrieves an aplicativo by its identifier.
   */
  async getById(idAplicativo: string, opts?: RequestOptions): Promise<Business> {
    if (!idAplicativo) {
      throw WompiError.validation("idAplicativo is required");
    }
    return this.http.request<Business>("GET", `/Aplicativo/${idAplicativo}`, {
      options: opts,
    });
  }

  async activateMpos(idAplicativo: string, opts?: RequestOptions): Promise<void> {
    if (!idAplicativo) {
      throw WompiError.validation("idAplicativo is required");
    }
    return this.http.request<void>("POST", `/Cuenta/${idAplicativo}/activar-mpos`, {
      options: opts,
    });
  }
}
