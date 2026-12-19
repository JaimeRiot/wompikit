import type {
  AddSignatureInput,
  AddSignatureResponse,
  CreateBandaTransactionInput,
  CreateMposTransactionInput,
  MposBandaTransactionOutput,
  MposTransactionOutput,
  RegisterMposInput,
  RegisterMposResponse,
  RequestMposInput,
  RequestMposResponse,
  RequestOptions,
  SendMposReceiptInput,
  TransactionDetail,
  WompiMposOutput,
} from "@wompikit/types";
import { z } from "zod";
import { WompiError } from "../errors.js";
import type { HttpClient } from "../http.js";

// `tipoTransaccion` is required and only 4 (MPosChip) / 5 (MPosContactless)
// are valid: the `0` shown in Wompi's JSON examples is a schema placeholder.
// See `MposTransactionInputType`.
const mposTxSchema = z.object({
  idAplicativo: z.string().nullish(),
  tlv: z.string().min(1, "tlv is required"),
  posId: z.string().min(1, "posId is required"),
  tipoTransaccion: z.union([z.literal(4), z.literal(5)], {
    errorMap: () => ({
      message: "tipoTransaccion is required and must be 4 (MPosChip) or 5 (MPosContactless)",
    }),
  }),
  datosAdicionales: z.record(z.string()).nullish(),
});

const bandaTxSchema = z.object({
  idAplicativo: z.string().nullish(),
  posId: z.string().min(1, "posId is required"),
  numeroTarjeta: z.string().min(13).max(19),
  mesVencimiento: z.number().int().min(1).max(12),
  anioVencimiento: z.number().int().min(2024),
  monto: z.number().positive("monto must be positive"),
  tarjetaBan: z.string().min(1, "tarjetaBan is required"),
  llaveTarjetaBan: z.string().min(1, "llaveTarjetaBan is required"),
  datosAdicionales: z.record(z.string()).nullish(),
});

const sendReceiptSchema = z.object({
  idTransaccion: z.string().min(1, "idTransaccion is required"),
  email: z.string().email("email must be a valid email").max(250),
});

const solicitarMposSchema = z.object({
  nombre: z.string().min(1),
  email: z.string().email(),
  celular: z.string().min(1),
  direccionEntrega: z.string().min(1),
  idDepartamento: z.number().int().nonnegative(),
  idMunicipio: z.number().int().nonnegative(),
  requiereCreditoFiscal: z.boolean().optional(),
  nombreRazonSocial: z.string().nullish(),
  numeroRegistro: z.string().nullish(),
  giro: z.string().nullish(),
  mpos: z.array(z.string()).nullish(),
});

const registrarMposSchema = z
  .array(
    z.object({
      mposId: z.string().min(1),
      friendlyName: z.string().min(1),
    })
  )
  .min(1);

export class MposResource {
  constructor(private readonly http: HttpClient) {}

  async createTransaction(
    input: CreateMposTransactionInput,
    opts?: RequestOptions
  ): Promise<MposTransactionOutput> {
    const validated = mposTxSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<MposTransactionOutput>("POST", "/TransaccionCompra/Mpos", {
      body: validated.data,
      options: opts,
    });
  }

  async createBanda(
    input: CreateBandaTransactionInput,
    opts?: RequestOptions
  ): Promise<MposBandaTransactionOutput> {
    const validated = bandaTxSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<MposBandaTransactionOutput>("POST", "/TransaccionCompra/Mpos/Banda", {
      body: validated.data,
      options: opts,
    });
  }

  /**
   * Emails the receipt of an Mpos transaction. Returns the transaction detail
   * as returned by the API.
   */
  async sendReceipt(
    input: SendMposReceiptInput,
    opts?: RequestOptions
  ): Promise<TransactionDetail> {
    const validated = sendReceiptSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<TransactionDetail>(
      "POST",
      `/TransaccionCompra/Mpos/${validated.data.idTransaccion}/enviar-comprobante`,
      {
        body: { email: validated.data.email },
        options: opts,
      }
    );
  }

  /**
   * Uploads the signature image for an Mpos transaction as multipart/form-data.
   */
  async addSignature(
    input: AddSignatureInput,
    opts?: RequestOptions
  ): Promise<AddSignatureResponse> {
    if (!input.idTransaccion || !input.file) {
      throw WompiError.validation("idTransaccion and file are required");
    }
    const formData = new FormData();
    formData.append("file", input.file);
    return this.http.request<AddSignatureResponse>(
      "POST",
      `/TransaccionCompra/Mpos/${input.idTransaccion}/firma`,
      {
        body: formData,
        options: opts,
      }
    );
  }

  async request(input: RequestMposInput, opts?: RequestOptions): Promise<RequestMposResponse> {
    const validated = solicitarMposSchema.safeParse(input);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<RequestMposResponse>("POST", "/Mpos/Solicitar", {
      body: validated.data,
      options: opts,
    });
  }

  async list(opts?: RequestOptions): Promise<WompiMposOutput[]> {
    return this.http.request<WompiMposOutput[]>("GET", "/Mpos", { options: opts });
  }

  /**
   * Registers one or more Mpos devices. The API accepts an array body and
   * returns an array with the registration result of each device.
   */
  async register(
    inputs: RegisterMposInput[],
    opts?: RequestOptions
  ): Promise<RegisterMposResponse[]> {
    const validated = registrarMposSchema.safeParse(inputs);
    if (!validated.success) {
      throw WompiError.validation(
        validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", "),
        validated.error
      );
    }
    return this.http.request<RegisterMposResponse[]>("POST", "/Mpos/Registrar", {
      body: validated.data,
      options: opts,
    });
  }

  async activate(idMpos: string, opts?: RequestOptions): Promise<void> {
    if (!idMpos) {
      throw WompiError.validation("idMpos is required");
    }
    return this.http.request<void>("POST", `/Mpos/${idMpos}/activar`, {
      options: opts,
    });
  }

  async deactivate(idMpos: string, opts?: RequestOptions): Promise<void> {
    if (!idMpos) {
      throw WompiError.validation("idMpos is required");
    }
    return this.http.request<void>("POST", `/Mpos/${idMpos}/desactivar`, {
      options: opts,
    });
  }
}
