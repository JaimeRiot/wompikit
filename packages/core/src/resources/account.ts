import type { CuentaOutputDto, RequestOptions, UpdateAddressInput } from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

const addressSchema = z.object({
  idDepartamento: z.number().int().nonnegative(),
  idMunicipio: z.number().int().nonnegative(),
  urbanizacion: z.string().min(1),
  calle: z.string().min(1),
  local: z.string().min(1),
});

export class AccountResource {
  constructor(private readonly http: HttpClient) {}

  async get(opts?: RequestOptions): Promise<CuentaOutputDto> {
    return this.http.request<CuentaOutputDto>("GET", "/Cuenta", { options: opts });
  }

  async delete(opts?: RequestOptions): Promise<void> {
    return this.http.request<void>("DELETE", "/Cuenta", { options: opts });
  }

  async updateAddress(
    idCuenta: string,
    direccion: UpdateAddressInput,
    opts?: RequestOptions
  ): Promise<CuentaOutputDto> {
    if (!idCuenta) {
      throw WompiError.validation("idCuenta is required");
    }
    const validated = addressSchema.safeParse(direccion);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<CuentaOutputDto>("PUT", `/Cuenta/${idCuenta}/Direccion`, {
      body: validated.data,
      options: opts,
    });
  }
}
