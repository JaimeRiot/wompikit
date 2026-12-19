import type { RegisterTapOnPhoneInput, RequestOptions } from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

const tapOnPhoneSchema = z.object({
  deviceId: z.string().min(1),
});

export class TapOnPhoneResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Enrolls a device for Tap on Phone on the given aplicativo.
   * The spec declares no success response schema for this operation.
   */
  async register(
    idAplicativo: string,
    input: RegisterTapOnPhoneInput,
    opts?: RequestOptions
  ): Promise<void> {
    if (!idAplicativo) {
      throw WompiError.validation("idAplicativo is required");
    }
    const validated = tapOnPhoneSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<void>("POST", `/Cuenta/${idAplicativo}/TapOnPhone`, {
      body: validated.data,
      options: opts,
    });
  }

  /**
   * Removes the Tap on Phone enrollment from the given aplicativo.
   */
  async unregister(idAplicativo: string, opts?: RequestOptions): Promise<void> {
    if (!idAplicativo) {
      throw WompiError.validation("idAplicativo is required");
    }
    return this.http.request<void>("DELETE", `/Cuenta/${idAplicativo}/TapOnPhone`, {
      options: opts,
    });
  }
}
