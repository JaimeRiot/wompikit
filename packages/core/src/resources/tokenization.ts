import type {
  CardTokenOutput,
  PagedResult,
  PaginationParams,
  RequestOptions,
  TokenizeCardInput,
  TokenizeCardOutput,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import { type HttpClient, compactQuery } from "../http.js";

const tokenizeSchema = z.object({
  numeroTarjeta: z.string().min(13).max(19),
  cvv: z.string().min(3).max(4),
  mesVencimiento: z.number().int().min(1).max(12),
  anioVencimiento: z.number().int().min(2024),
  nombreEnTarjeta: z.string().max(50).nullish(),
  idGrupoTarjetas: z.string().nullish(),
});

export class TokenizationResource {
  constructor(private readonly http: HttpClient) {}

  async create(input: TokenizeCardInput, opts?: RequestOptions): Promise<TokenizeCardOutput> {
    const validated = tokenizeSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<TokenizeCardOutput>("POST", "/Tokenizacion", {
      body: validated.data,
      options: opts,
    });
  }

  /**
   * Lists the tokenized cards of the account.
   *
   * The endpoint returns a paged wrapper, so pagination is forwarded when
   * provided (`PaginaActual` / `CantidadPorPagina`).
   */
  async list(
    params?: PaginationParams,
    opts?: RequestOptions
  ): Promise<PagedResult<CardTokenOutput>> {
    return this.http.request<PagedResult<CardTokenOutput>>("GET", "/Tokenizacion", {
      query: compactQuery({
        PaginaActual: params?.page,
        CantidadPorPagina: params?.pageSize,
      }),
      options: opts,
    });
  }

  /**
   * Deletes a tokenized card. The spec declares no success response body.
   */
  async delete(tokenId: string, opts?: RequestOptions): Promise<void> {
    if (!tokenId) {
      throw WompiError.validation("tokenId is required");
    }
    return this.http.request<void>("DELETE", `/Tokenizacion/${tokenId}`, {
      options: opts,
    });
  }
}
