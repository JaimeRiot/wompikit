import type {
  BitcoinTransactionResponse,
  CreateBitcoinTransactionInput,
  RequestOptions,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

const bitcoinSchema = z.object({
  idAplicativo: z.string().min(1),
  monto: z.number().positive(),
  emailCliente: z.string().email().optional(),
  urlRedirect: z.string().url().optional(),
});

export class BitcoinResource {
  constructor(private readonly http: HttpClient) {}

  async create(
    input: CreateBitcoinTransactionInput,
    opts?: RequestOptions
  ): Promise<BitcoinTransactionResponse> {
    const validated = bitcoinSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<BitcoinTransactionResponse>("POST", "/TransaccionCompra/Bitcoin", {
      body: validated.data,
      options: opts,
    });
  }
}
