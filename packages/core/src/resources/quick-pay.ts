import type {
  CreateQuickPayTransactionInput,
  QuickPayTransactionResponse,
  RequestOptions,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

const quickPaySchema = z.object({
  monto: z.number().positive(),
  configuracion: z
    .object({
      emailsNotificacion: z.string().nullish(),
      urlWebhook: z.string().url().nullish(),
      telefonosNotificacion: z.string().nullish(),
      notificarTransaccionCliente: z.boolean().nullish(),
    })
    .optional(),
  datosAdicionales: z.record(z.string(), z.unknown()).nullish(),
  idExterno: z.string().nullish(),
});

export class QuickPayResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Creates a Quick-pay transaction (QR generated from a payment link).
   */
  async create(
    input: CreateQuickPayTransactionInput,
    opts?: RequestOptions
  ): Promise<QuickPayTransactionResponse> {
    const validated = quickPaySchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<QuickPayTransactionResponse>("POST", "/TransaccionCompra/Quick-pay", {
      body: validated.data,
      options: opts,
    });
  }
}
