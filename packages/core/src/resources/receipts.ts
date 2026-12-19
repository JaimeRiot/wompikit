import type { PaymentReceipt, RequestOptions } from "@wompikit/types";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

export class ReceiptsResource {
  constructor(private readonly http: HttpClient) {}

  async get(idTransaccion: string, opts?: RequestOptions): Promise<PaymentReceipt> {
    if (!idTransaccion) {
      throw WompiError.validation("idTransaccion is required");
    }
    return this.http.request<PaymentReceipt>(
      "GET",
      `/TransaccionCompra/${idTransaccion}/comprobante`,
      { options: opts }
    );
  }
}
