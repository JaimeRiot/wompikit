import type {
  AddPaymentLinkImageOptions,
  CreatePaymentLinkInput,
  CreatePaymentLinkOutput,
  PagedResult,
  PaymentLinkImageResponse,
  PaymentLinkImageSource,
  PaymentLinkListFilters,
  PaymentLinkOutput,
  RequestOptions,
  UpdatePaymentLinkInput,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import { type HttpClient, compactQuery } from "../http.js";
import { imageSourceToFormData } from "./image-upload.js";

const paymentMethodsSchema = z.object({
  permitirTarjetaCreditoDebido: z.boolean().optional(),
  permitirPagoConPuntoAgricola: z.boolean().optional(),
  permitirPagoEnCuotasAgricola: z.boolean().optional(),
  permitirPagoEnBitcoin: z.boolean().optional(),
  permitePagoQuickPay: z.boolean().optional(),
  permitePagoNequi: z.boolean().optional(),
});

const cantidadCuotasSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
  z.literal(8),
  z.literal(9),
  z.literal(10),
  z.literal(11),
  z.literal(12),
  z.literal(18),
  z.literal(24),
  z.literal(36),
]);

const infoProductoSchema = z.object({
  descripcionProducto: z.string().nullish(),
  urlImagenProducto: z.string().url("urlImagenProducto must be a valid URL").nullish(),
});

const configuracionSchema = z.object({
  urlRedirect: z.string().url("urlRedirect must be a valid URL").nullish(),
  esMontoEditable: z.boolean().nullish(),
  esCantidadEditable: z.boolean().nullish(),
  cantidadPorDefecto: z.number().int().min(1).nullish(),
  duracionInterfazIntentoMinutos: z.number().int().min(10).max(60).nullish(),
  urlRetorno: z.string().url("urlRetorno must be a valid URL").nullish(),
  emailsNotificacion: z.string().nullish(),
  urlWebhook: z.string().url("urlWebhook must be a valid URL").nullish(),
  telefonosNotificacion: z.string().nullish(),
  notificarTransaccionCliente: z.boolean().nullish(),
});

const vigenciaSchema = z.object({
  fechaInicio: z.string().nullish(),
  fechaFin: z.string().nullish(),
});

const limitesDeUsoSchema = z.object({
  cantidadMaximaPagosExitosos: z.number().int().nonnegative().nullish(),
  cantidadMaximaPagosFallidos: z.number().int().nonnegative().nullish(),
});

/**
 * Mirrors `CrearEnlaceDto`. `monto` is in US dollars (minimum 0.01); leaving it
 * `null` creates an open-amount link. Wompi ignores unknown fields, so a
 * misspelled amount key silently produces a link with `monto: null`; the
 * schema is strict so a residual `precio` fails client-side instead.
 */
const createPaymentLinkSchema = z
  .object({
    nombreProducto: z.string().min(1, "nombreProducto is required").max(500),
    monto: z.number().min(0.01, "monto must be at least 0.01 USD").nullish(),
    identificadorEnlaceComercio: z.string().max(500).nullish(),
    idAplicativo: z.string().nullish(),
    formaPago: paymentMethodsSchema.nullish(),
    cantidadMaximaCuotas: cantidadCuotasSchema.nullish(),
    infoProducto: infoProductoSchema.nullish(),
    configuracion: configuracionSchema.nullish(),
    vigencia: vigenciaSchema.nullish(),
    limitesDeUso: limitesDeUsoSchema.nullish(),
    datosAdicionales: z.record(z.string(), z.string()).nullish(),
    idGrupoTarjetas: z.string().max(50).nullish(),
  })
  .strict();

export class PaymentLinksResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Creates a new payment link in Wompi.
   */
  async create(
    input: CreatePaymentLinkInput,
    opts?: RequestOptions
  ): Promise<CreatePaymentLinkOutput> {
    const validated = createPaymentLinkSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<CreatePaymentLinkOutput>("POST", "/EnlacePago", {
      body: validated.data,
      options: opts,
    });
  }

  /**
   * Lists payment links.
   *
   * Forwards every filter Wompi documents for `GET /EnlacePago` (validity
   * window, name, business, active flag and an explicit id list) plus
   * pagination; unset filters are omitted from the query string.
   */
  async list(
    filters?: PaymentLinkListFilters,
    opts?: RequestOptions
  ): Promise<PagedResult<PaymentLinkOutput>> {
    return this.http.request<PagedResult<PaymentLinkOutput>>("GET", "/EnlacePago", {
      query: compactQuery({
        PaginaActual: filters?.page,
        CantidadPorPagina: filters?.pageSize,
        FechaInicioVigencia: filters?.fechaInicioVigencia,
        FechaFinVigencia: filters?.fechaFinVigencia,
        Nombre: filters?.nombre,
        IdAplicativo: filters?.idAplicativo,
        Activo: filters?.activo,
        Ids: filters?.ids?.length ? filters.ids.join(",") : undefined,
      }),
      options: opts,
    });
  }

  /**
   * Retrieves a specific payment link by ID.
   */
  async get(idEnlace: string, opts?: RequestOptions): Promise<PaymentLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<PaymentLinkOutput>("GET", `/EnlacePago/${idEnlace}`, {
      options: opts,
    });
  }

  /**
   * Alias for get()
   */
  async getById(idEnlace: string, opts?: RequestOptions): Promise<PaymentLinkOutput> {
    return this.get(idEnlace, opts);
  }

  /**
   * Updates an existing payment link.
   *
   * `EditarEnlaceDto` requires `nombreProducto` and
   * `identificadorEnlaceComercio`: the live API answers `400` for a partial
   * body (verified 2026-09-27), so both must be sent on every update. The
   * identifier is echoed by `get()` in `nombreEnlace`.
   */
  async update(
    idEnlace: string,
    input: UpdatePaymentLinkInput,
    opts?: RequestOptions
  ): Promise<PaymentLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<PaymentLinkOutput>("PUT", `/EnlacePago/${idEnlace}`, {
      body: input,
      options: opts,
    });
  }

  /**
   * Activates a payment link.
   */
  async activate(idEnlace: string, opts?: RequestOptions): Promise<PaymentLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<PaymentLinkOutput>("PUT", `/EnlacePago/${idEnlace}/activar`, {
      options: opts,
    });
  }

  /**
   * Deactivates a payment link.
   */
  async deactivate(idEnlace: string, opts?: RequestOptions): Promise<PaymentLinkOutput> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<PaymentLinkOutput>("PUT", `/EnlacePago/${idEnlace}/desactivar`, {
      options: opts,
    });
  }

  /**
   * Uploads an image for a payment link.
   *
   * The request is sent as `multipart/form-data` with a binary `imagen` part,
   * which is what the Wompi spec declares for this endpoint — the previous
   * `{ imagenBase64 }` JSON body did not match it. `esPrincipal` is forwarded
   * as a query param so the image can be marked as the link's main one.
   *
   * @param idEnlace - Payment link id.
   * @param image - Image bytes (`Blob`/`File`, `Uint8Array`, `ArrayBuffer`) or
   *   a base64 string (decoded for backwards compatibility).
   * @param opts - Request options; `esPrincipal` marks the image as main.
   */
  async addImage(
    idEnlace: string,
    image: PaymentLinkImageSource,
    opts?: AddPaymentLinkImageOptions
  ): Promise<PaymentLinkImageResponse> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<PaymentLinkImageResponse>("POST", `/EnlacePago/${idEnlace}/imagen`, {
      body: imageSourceToFormData(image),
      query: compactQuery({ esPrincipal: opts?.esPrincipal }),
      options: opts,
    });
  }

  /**
   * Removes an image from a payment link.
   */
  async removeImage(idEnlace: string, opts?: RequestOptions): Promise<void> {
    if (!idEnlace) {
      throw WompiError.validation("idEnlace is required");
    }
    return this.http.request<void>("DELETE", `/EnlacePago/${idEnlace}/imagen`, {
      options: opts,
    });
  }
}
