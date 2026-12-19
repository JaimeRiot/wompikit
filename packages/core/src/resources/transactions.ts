import type {
  CancelVisaDirectTransactionInput,
  Create3DSTransactionInput,
  Create3DSTransactionOutput,
  CreateTokenizedTransactionInput,
  CreateTokenizedTransactionOutput,
  CreateTransactionInput,
  CreateTransactionOutput,
  CreateVisaDirectTransactionInput,
  CreateVisaDirectTransactionOutput,
  PagedResult,
  RequestOptions,
  TransactionDetail,
  TransactionListFilters,
  TransactionOutput,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import { compactQuery, type HttpClient } from "../http.js";

const cardSchema = z.object({
  numeroTarjeta: z.string().min(13).max(19),
  cvv: z.string().min(3).max(4),
  mesVencimiento: z.number().int().min(1).max(12),
  anioVencimiento: z.number().int().min(2024),
});

/**
 * Stricter card rules for `POST /TransaccionCompra`.
 *
 * `docs.wompi.sv/metodos-api/crear-transaccion-compra` is explicit about two
 * restrictions the shared {@link cardSchema} does not enforce: the card number
 * must **not** start with `3` (American Express is not accepted on this
 * endpoint) and the CVV must be **exactly 3 digits**. Failing client-side is
 * better than paying a round trip to a `400`.
 */
const directChargeCardSchema = cardSchema.extend({
  numeroTarjeta: z
    .string()
    .min(13)
    .max(19)
    .refine(
      (pan) => !pan.startsWith("3"),
      "numeroTarjeta must not start with 3: POST /TransaccionCompra does not accept American Express"
    ),
  cvv: z.string().regex(/^[0-9]{3}$/, "cvv must be exactly 3 digits"),
});

const tokenizedCardSchema = z.object({
  cvv: z.string().min(3).max(4),
  token: z.string().min(1).optional(),
});

const configurationSchema = z.object({
  emailsNotificacion: z.string().nullish(),
  urlWebhook: z.string().url().nullish(),
  telefonosNotificacion: z.string().nullish(),
  notificarTransaccionCliente: z.boolean().nullish(),
});

const additionalDataSchema = z.record(z.string(), z.string()).nullish();

const createTransactionSchema = z.object({
  tarjetaCreditoDebido: directChargeCardSchema.nullish(),
  monto: z.number().positive("monto must be positive"),
  emailCliente: z.string().email("emailCliente must be a valid email"),
  nombreCliente: z.string().min(1, "nombreCliente is required"),
  formaPago: z.number().int().min(0).max(5).nullish(),
  configuracion: configurationSchema.nullish(),
  datosAdicionales: additionalDataSchema,
  cantidadCuotas: z
    .union([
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
    ])
    .nullish(),
  idExterno: z.string().max(50).nullish(),
  idGrupoTarjetas: z.string().max(50).nullish(),
});

const create3DSSchema = z
  .object({
    tarjetaCreditoDebido: cardSchema.nullish(),
    // Accepted alias: Wompi's docs use this spelling in the field table while
    // the request example (and the OpenAPI spec) use `tarjetaCreditoDebido`.
    // Whatever the caller sends, only `tarjetaCreditoDebido` is forwarded.
    tarjetaCreditoDebito: cardSchema.nullish(),
    datosTarjetaTokenizada: tokenizedCardSchema.nullish(),
    monto: z.number().positive("monto must be positive"),
    configuracion: configurationSchema.nullish(),
    urlRedirect: z.string().url("urlRedirect must be a valid URL"),
    nombre: z.string().min(1).max(50),
    apellido: z.string().min(1).max(50),
    email: z.string().email("email must be a valid email").max(200),
    ciudad: z.string().min(1).max(50),
    direccion: z.string().min(1).max(50),
    idPais: z.string().min(1),
    idRegion: z.string().min(1),
    codigoPostal: z.string().min(1).max(50),
    telefono: z
      .string()
      .regex(/^[0-9]+$/, "telefono must contain only digits")
      .max(20),
    datosAdicionales: additionalDataSchema,
    idExterno: z.string().max(50).nullish(),
    idGrupoTarjetas: z.string().max(50).nullish(),
  })
  .refine(
    (value) =>
      Boolean(value.tarjetaCreditoDebido ?? value.tarjetaCreditoDebito) !==
      Boolean(value.datosTarjetaTokenizada),
    "3DS transactions require exactly one of tarjetaCreditoDebido (or its alias tarjetaCreditoDebito) or datosTarjetaTokenizada"
  );

const tokenizedTransactionSchema = z.object({
  monto: z.number().positive("monto must be positive"),
  emailCliente: z.string().email("emailCliente must be a valid email"),
  nombreCliente: z.string().min(1, "nombreCliente is required"),
  tokenTarjeta: z.string().min(1, "tokenTarjeta is required"),
  // Required by Wompi's docs and accepted by the live API, even though
  // `CrearTransaccionTokenizadaSin3DsDto` does not declare it (the CVV lives in
  // `DatosTarjetaTokenizadaDto` in the spec).
  cvv: z.string().min(3, "cvv must have at least 3 digits").max(4),
  configuracion: configurationSchema.nullish(),
  datosAdicionales: additionalDataSchema,
});

const visaDirectSenderSchema = z.object({
  datosTarjeta: cardSchema,
  nombre: z.string().min(2).max(15),
  apellido: z.string().min(2).max(14),
  email: z.string().email(),
  ciudad: z.string().min(1).max(25),
  direccion: z.string().min(1).max(35),
  idPais: z.string().min(1),
  idRegion: z.string().min(1),
  codigoPostal: z.string().min(1).max(50),
  telefono: z
    .string()
    .regex(/^[0-9]+$/)
    .max(20),
});

const createVisaDirectSchema = z.object({
  remitente: visaDirectSenderSchema,
  configuracion: configurationSchema.nullish(),
  monto: z.number().positive("monto must be positive"),
  datosAdicionales: additionalDataSchema,
  idExterno: z.string().max(50).nullish(),
  idGrupoTarjetas: z.string().max(50).nullish(),
  urlRedireccion: z.string().url("urlRedireccion must be a valid URL"),
  tipoTransferenciaVisa: z.union([z.literal(0), z.literal(1)]),
  conceptoPagoVisa: z.string().min(1).max(12),
  descripcion: z.string().max(150).nullish(),
});

const cancelVisaDirectSchema = z.object({
  numeroTarjeta: z.string().min(13).max(19),
  razonAnulacion: z.string().min(1).max(500).nullish(),
});

function validationError(error: z.ZodError): WompiError {
  return WompiError.validation(
    error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
    error
  );
}

/**
 * Collapses the `tarjetaCreditoDebito` alias into `tarjetaCreditoDebido` so the
 * API never receives both spellings (an unknown property could be rejected or
 * silently ignored).
 */
function normalize3DSBody(data: Record<string, unknown>): Record<string, unknown> {
  const { tarjetaCreditoDebito, tarjetaCreditoDebido, ...rest } = data;
  const card = tarjetaCreditoDebido ?? tarjetaCreditoDebito;
  return card ? { ...rest, tarjetaCreditoDebido: card } : rest;
}

export class TransactionsResource {
  constructor(private readonly http: HttpClient) {}

  async create(
    input: CreateTransactionInput,
    opts?: RequestOptions
  ): Promise<CreateTransactionOutput> {
    const validated = createTransactionSchema.safeParse(input);
    if (!validated.success) {
      throw validationError(validated.error);
    }
    return this.http.request<CreateTransactionOutput>("POST", "/TransaccionCompra", {
      body: validated.data,
      options: opts,
    });
  }

  /**
   * Starts a 3DS transaction and returns the `urlCompletarPago3Ds` the payer
   * must be redirected to.
   */
  async create3DS(
    input: Create3DSTransactionInput,
    opts?: RequestOptions
  ): Promise<Create3DSTransactionOutput> {
    const validated = create3DSSchema.safeParse(input);
    if (!validated.success) {
      throw validationError(validated.error);
    }
    return this.http.request<Create3DSTransactionOutput>("POST", "/TransaccionCompra/3DS", {
      body: normalize3DSBody(validated.data),
      options: opts,
    });
  }

  /**
   * Charges a tokenized card without 3DS. The card must be tokenized first
   * with `tokenization.create()`.
   */
  async createTokenized(
    input: CreateTokenizedTransactionInput,
    opts?: RequestOptions
  ): Promise<CreateTokenizedTransactionOutput> {
    const validated = tokenizedTransactionSchema.safeParse(input);
    if (!validated.success) {
      throw validationError(validated.error);
    }
    return this.http.request<CreateTokenizedTransactionOutput>(
      "POST",
      "/TransaccionCompra/TokenizadaSin3Ds",
      {
        body: validated.data,
        options: opts,
      }
    );
  }

  /**
   * Starts a VISA Direct funds transfer.
   *
   * VISA Direct requires additional permissions enabled by Wompi support
   * before it can be used; without them the API rejects the request.
   */
  async createVisaDirect(
    input: CreateVisaDirectTransactionInput,
    opts?: RequestOptions
  ): Promise<CreateVisaDirectTransactionOutput> {
    const validated = createVisaDirectSchema.safeParse(input);
    if (!validated.success) {
      throw validationError(validated.error);
    }
    return this.http.request<CreateVisaDirectTransactionOutput>(
      "POST",
      "/TransaccionCompra/visa-direct",
      {
        body: validated.data,
        options: opts,
      }
    );
  }

  /**
   * Cancels a VISA Direct funds transfer.
   *
   * VISA Direct requires additional permissions enabled by Wompi support
   * before it can be used; without them the API rejects the request.
   */
  async cancelVisaDirect(
    idTransaccion: string,
    input: CancelVisaDirectTransactionInput,
    opts?: RequestOptions
  ): Promise<CreateVisaDirectTransactionOutput> {
    if (!idTransaccion) {
      throw WompiError.validation("idTransaccion is required");
    }
    const validated = cancelVisaDirectSchema.safeParse(input);
    if (!validated.success) {
      throw validationError(validated.error);
    }
    return this.http.request<CreateVisaDirectTransactionOutput>(
      "PUT",
      `/TransaccionCompra/visa-direct/${idTransaccion}/anular`,
      {
        body: validated.data,
        options: opts,
      }
    );
  }

  /**
   * Lists transactions.
   *
   * Forwards every filter Wompi documents for `GET /TransaccionCompra` (date
   * and amount windows, bank account, payment method, result, customer email
   * and business) plus pagination. Wompi exposes **no** `idExterno` filter.
   */
  async list(
    filters?: TransactionListFilters,
    opts?: RequestOptions
  ): Promise<PagedResult<TransactionOutput>> {
    return this.http.request<PagedResult<TransactionOutput>>("GET", "/TransaccionCompra", {
      query: compactQuery({
        PaginaActual: filters?.page,
        CantidadPorPagina: filters?.pageSize,
        fechaInicio: filters?.fechaInicio,
        fechaFin: filters?.fechaFin,
        numeroCuenta: filters?.numeroCuenta,
        formaPago: filters?.formaPago,
        resultadoTransaccion: filters?.resultadoTransaccion,
        emailCliente: filters?.emailCliente,
        idAplicativo: filters?.idAplicativo,
        montoInicial: filters?.montoInicial,
        montoFinal: filters?.montoFinal,
      }),
      options: opts,
    });
  }

  async get(idTransaccion: string, opts?: RequestOptions): Promise<TransactionDetail> {
    if (!idTransaccion) {
      throw WompiError.validation("idTransaccion is required");
    }
    return this.http.request<TransactionDetail>("GET", `/TransaccionCompra/${idTransaccion}`, {
      options: opts,
    });
  }

  /**
   * Alias for get()
   */
  async getById(idTransaccion: string, opts?: RequestOptions): Promise<TransactionDetail> {
    return this.get(idTransaccion, opts);
  }
}
