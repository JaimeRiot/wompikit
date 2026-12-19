import type {
  CreateQRTransactionInput,
  FinalizeQRTransactionInput,
  QRTransactionResponse,
  RequestOptions,
  TransactionOutput,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

const qrSchema = z.object({
  urlEnlacePago: z.string().url(),
  datosAdicionales: z.record(z.string(), z.unknown()).nullish(),
});

const finalizeSchema = z.object({
  resultadoTransaccion: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  fechaTransaccion: z.string().datetime({ offset: true }),
  codigoAutorizacion: z.string().nullish(),
  identificadorTransaccion: z.string().nullish(),
  mensajeRespuesta: z.string().nullish(),
  datosAdicionales: z.record(z.string(), z.unknown()).nullish(),
});

export class QrResource {
  constructor(private readonly http: HttpClient) {}

  async create(
    input: CreateQRTransactionInput,
    opts?: RequestOptions
  ): Promise<QRTransactionResponse> {
    const validated = qrSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<QRTransactionResponse>("POST", "/TransaccionCompra/PagoQr", {
      body: validated.data,
      options: opts,
    });
  }

  async finalize(
    idTransaccion: string,
    input: FinalizeQRTransactionInput,
    opts?: RequestOptions
  ): Promise<TransactionOutput> {
    if (!idTransaccion) {
      throw WompiError.validation("idTransaccion is required");
    }
    const validated = finalizeSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<TransactionOutput>(
      "PUT",
      `/TransaccionCompra/PagoQr/${idTransaccion}`,
      {
        body: validated.data,
        options: opts,
      }
    );
  }
}
