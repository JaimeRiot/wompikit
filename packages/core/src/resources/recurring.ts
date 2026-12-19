import type {
  AddPaymentLinkImageOptions,
  CreateRecurringLinkInput,
  CreateRecurringLinkOutput,
  PagedResult,
  PaginationParams,
  PaymentLinkImageResponse,
  PaymentLinkImageSource,
  RecurringLinkOutput,
  RequestOptions,
  SubscriptionOutput,
  UpdateRecurringLinkInput,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import { compactQuery, type HttpClient } from "../http.js";
import { imageSourceToFormData } from "./image-upload.js";

/**
 * Mirrors `CrearEnlacePagoRecurrenteDto`. `monto` is in US dollars (the spec
 * declares no minimum, the SDK requires a positive amount). The schema is
 * strict so a residual `precio` (cents) or `nombreProducto` fails loudly
 * instead of being dropped by zod and then ignored by Wompi.
 */
const createRecurringSchema = z
  .object({
    nombre: z.string().min(1, "nombre is required").max(200),
    monto: z.number().positive("monto must be a positive number in USD"),
    diaDePago: z.number().int().min(1).max(31, "diaDePago must be between 1 and 31"),
    idAplicativo: z.string().max(100).nullish(),
    descripcionProducto: z.string().max(3000).nullish(),
  })
  .strict();

/**
 * Mirrors `EditarEnlacePagoRecurrenteDto`: the spec requires `nombre` and
 * `monto`, the other fields are optional.
 */
const updateRecurringSchema = z
  .object({
    nombre: z.string().min(1, "nombre is required").max(200),
    monto: z.number().positive("monto must be a positive number in USD"),
    diaDePago: z.number().int().min(1).max(31, "diaDePago must be between 1 and 31").nullish(),
    idAplicativo: z.string().max(100).nullish(),
    descripcionProducto: z.string().max(3000).nullish(),
  })
  .strict();

export class RecurringResource {
  constructor(private readonly http: HttpClient) {}

  async create(
    input: CreateRecurringLinkInput,
    opts?: RequestOptions
  ): Promise<CreateRecurringLinkOutput> {
    const validated = createRecurringSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<CreateRecurringLinkOutput>("POST", "/EnlacePagoRecurrente", {
      body: validated.data,
      options: opts,
    });
  }

  async list(
    params?: PaginationParams,
    opts?: RequestOptions
  ): Promise<PagedResult<RecurringLinkOutput>> {
    return this.http.request<PagedResult<RecurringLinkOutput>>("GET", "/EnlacePagoRecurrente", {
      query: compactQuery({
        PaginaActual: params?.page,
        CantidadPorPagina: params?.pageSize,
      }),
      options: opts,
    });
  }

  async get(idEnlace: string, opts?: RequestOptions): Promise<RecurringLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<RecurringLinkOutput>("GET", `/EnlacePagoRecurrente/${idEnlace}`, {
      options: opts,
    });
  }

  async update(
    idEnlace: string,
    input: UpdateRecurringLinkInput,
    opts?: RequestOptions
  ): Promise<RecurringLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    const validated = updateRecurringSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<RecurringLinkOutput>("PUT", `/EnlacePagoRecurrente/${idEnlace}`, {
      body: validated.data,
      options: opts,
    });
  }

  /**
   * Deactivates a recurring payment link.
   */
  async deactivate(idEnlace: string, opts?: RequestOptions): Promise<RecurringLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<RecurringLinkOutput>("POST", `/EnlacePagoRecurrente/${idEnlace}`, {
      options: opts,
    });
  }

  /**
   * Lists the subscriptions of a recurring payment link. The spec returns a
   * plain array (not a paged wrapper) while still accepting pagination filters.
   */
  async subscribers(
    idEnlace: string,
    params?: PaginationParams,
    opts?: RequestOptions
  ): Promise<SubscriptionOutput[]> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<SubscriptionOutput[]>(
      "GET",
      `/EnlacePagoRecurrente/${idEnlace}/suscripciones`,
      {
        query: compactQuery({
          PaginaActual: params?.page,
          SuscripcionesPorPagina: params?.pageSize,
        }),
        options: opts,
      }
    );
  }

  /**
   * Uploads an image for a recurring payment link.
   *
   * `POST /EnlacePagoRecurrente/{id}/imagen` is declared in Wompi's OpenAPI
   * spec as `multipart/form-data` with a binary `imagen` part; this method
   * mirrors `paymentLinks.addImage()`.
   *
   * @param idEnlace - Recurring link id.
   * @param image - Image bytes (`Blob`/`File`, `Uint8Array`, `ArrayBuffer`) or
   *   a base64 string.
   */
  async addImage(
    idEnlace: string,
    image: PaymentLinkImageSource,
    opts?: AddPaymentLinkImageOptions
  ): Promise<PaymentLinkImageResponse> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<PaymentLinkImageResponse>(
      "POST",
      `/EnlacePagoRecurrente/${idEnlace}/imagen`,
      {
        body: imageSourceToFormData(image),
        options: opts,
      }
    );
  }

  /**
   * Removes the image of a recurring payment link
   * (`DELETE /EnlacePagoRecurrente/{id}/imagen`).
   */
  async removeImage(idEnlace: string, opts?: RequestOptions): Promise<void> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<void>("DELETE", `/EnlacePagoRecurrente/${idEnlace}/imagen`, {
      options: opts,
    });
  }
}
