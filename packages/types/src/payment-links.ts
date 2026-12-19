/**
 * Types for Wompi Payment Links (/EnlacePago).
 */

import type { CantidadCuotas } from "./business.js";
import type { PaginationParams, RequestOptions } from "./common.js";
import type { TransactionOutput } from "./transactions.js";

/**
 * Widens a read model into a write payload: every property becomes optional and
 * accepts `undefined` explicitly, which is what `exactOptionalPropertyTypes`
 * requires when forwarding a partially-built object.
 */
type PaymentLinkWrite<T> = { [K in keyof T]?: T[K] | undefined };

/**
 * Body of `POST /EnlacePago` (`CrearEnlaceDto`).
 *
 * The real DTO is nested: product copy lives in `infoProducto`, redirect and
 * notification settings in `configuracion`, validity in `vigencia`, and usage
 * caps in `limitesDeUso`.
 *
 * The amount is `monto`, expressed in **US dollars** (minimum `0.01`) — the
 * API ignores a `precio` field, so links created with it end up with
 * `monto: null` (the payer types the amount). Leave `monto` unset/`null` only
 * when you intentionally want an open-amount link.
 *
 * The spec marks `identificadorEnlaceComercio` as required; the SDK keeps it
 * optional because the API accepts a link without it.
 */
export interface CreatePaymentLinkInput {
  nombreProducto: string;
  monto?: number | null;
  identificadorEnlaceComercio?: string | null;
  idAplicativo?: string | null;
  formaPago?: PaymentLinkWrite<PaymentLinkPaymentMethods> | null;
  cantidadMaximaCuotas?: CantidadCuotas | null;
  infoProducto?: PaymentLinkWrite<PaymentLinkProductInfo> | null;
  configuracion?: PaymentLinkWrite<PaymentLinkConfig> | null;
  vigencia?: PaymentLinkWrite<PaymentLinkValidity> | null;
  limitesDeUso?: PaymentLinkWrite<PaymentLinkUsageLimits> | null;
  datosAdicionales?: Record<string, string> | null;
  idGrupoTarjetas?: string | null;
}

/**
 * Body of `PUT /EnlacePago/{id}` (`EditarEnlaceDto`).
 *
 * `nombreProducto` and `identificadorEnlaceComercio` are **required**: the spec
 * declares both and the live API enforces it — a partial body such as
 * `{ monto: 2.5 }` answers `400` with "El nombre del producto es requerido" /
 * "El identitficador único del enlace de pago es requerido" (verified
 * 2026-09-27). The API does not return `identificadorEnlaceComercio` under that
 * name, but it echoes it in {@link PaymentLinkOutput.nombreEnlace}, so the
 * value can be recovered from `get()` before updating. The remaining fields are
 * optional and only the ones you send are changed.
 */
export interface UpdatePaymentLinkInput {
  nombreProducto: string;
  monto?: number | null;
  identificadorEnlaceComercio: string;
  formaPago?: PaymentLinkWrite<PaymentLinkPaymentMethods> | null;
  cantidadMaximaCuotas?: CantidadCuotas | null;
  infoProducto?: PaymentLinkWrite<PaymentLinkProductInfo> | null;
  configuracion?: PaymentLinkWrite<PaymentLinkConfig> | null;
  vigencia?: PaymentLinkWrite<PaymentLinkValidity> | null;
  limitesDeUso?: PaymentLinkWrite<PaymentLinkUsageLimits> | null;
  datosAdicionales?: Record<string, string> | null;
  idGrupoTarjetas?: string | null;
}

/**
 * Mirrors Wompi's `CrearEnlacePagoOutputDto` (POST /EnlacePago).
 */
export interface CreatePaymentLinkOutput {
  idEnlace: number;
  urlQrCodeEnlace: string | null;
  urlEnlace: string | null;
  estaProductivo: boolean;
  urlEnlaceLargo: string | null;
}

/**
 * Shape returned by POST /EnlacePago/{id}/imagen.
 *
 * The Wompi OpenAPI spec declares no success response schema for the image
 * endpoints, so this type documents the fields the SDK expects.
 */
export interface PaymentLinkImageResponse {
  idEnlace: string;
  imagenUrl: string;
}

/**
 * Filters accepted by `GET /EnlacePago`.
 *
 * Wompi documents all of them as optional (`docs.wompi.sv/metodos-api/obtener-enlacepago`):
 * validity window, link name, business, active flag and an explicit id list.
 * The SDK maps them to the documented query names and skips the ones you leave
 * unset.
 */
export interface PaymentLinkListFilters extends PaginationParams {
  /** `FechaInicioVigencia` — links whose validity starts on/after this date. */
  fechaInicioVigencia?: string | undefined;
  /** `FechaFinVigencia` — links whose validity ends on/before this date. */
  fechaFinVigencia?: string | undefined;
  /** `Nombre` — link name. */
  nombre?: string | undefined;
  /** `IdAplicativo` — business the link belongs to. */
  idAplicativo?: string | undefined;
  /** `Activo` — only active (`true`) or inactive (`false`) links. */
  activo?: boolean | undefined;
  /** `Ids` — restrict the listing to these link ids. Sent comma-separated. */
  ids?: number[] | undefined;
}

/**
 * Bytes accepted by the image endpoints.
 *
 * Wompi expects `multipart/form-data` with a binary `imagen` part, so a
 * `Blob`/`File` (browser) or `Uint8Array`/`ArrayBuffer` is sent as-is. A
 * `string` is decoded from base64 for backwards compatibility with the old
 * JSON `{ imagenBase64 }` payload the SDK used to send.
 */
export type PaymentLinkImageSource = Blob | Uint8Array | ArrayBuffer | string;

/**
 * Options for `paymentLinks.addImage()` / `recurring.addImage()`.
 */
export interface AddPaymentLinkImageOptions extends RequestOptions {
  /**
   * `esPrincipal` query param: mark the uploaded image as the link's main one.
   * Only documented for `/EnlacePago/{id}/imagen`.
   */
  esPrincipal?: boolean | undefined;
}

/**
 * Mirrors Wompi's `EnlaceFormaPago`.
 */
export interface PaymentLinkPaymentMethods {
  permitirTarjetaCreditoDebido: boolean;
  permitirPagoConPuntoAgricola: boolean;
  permitirPagoEnCuotasAgricola: boolean;
  permitirPagoEnBitcoin: boolean;
  permitePagoQuickPay: boolean;
  permitePagoNequi: boolean;
}

/**
 * Mirrors Wompi's `EnlaceInfoProducto`.
 */
export interface PaymentLinkProductInfo {
  descripcionProducto: string | null;
  urlImagenProducto: string | null;
}

/**
 * Mirrors Wompi's `EnlaceConfiguracion`.
 */
export interface PaymentLinkConfig {
  urlRedirect: string | null;
  esMontoEditable: boolean | null;
  esCantidadEditable: boolean | null;
  cantidadPorDefecto: number | null;
  duracionInterfazIntentoMinutos: number | null;
  urlRetorno: string | null;
  emailsNotificacion: string | null;
  urlWebhook: string | null;
  telefonosNotificacion: string | null;
  notificarTransaccionCliente: boolean | null;
}

/**
 * Mirrors Wompi's `ImagenEnlacePagoOutputDto`.
 */
export interface PaymentLinkImage {
  url: string | null;
  esPrincipal: boolean;
}

/**
 * Mirrors Wompi's `EnlaceVigencia`.
 */
export interface PaymentLinkValidity {
  fechaInicio: string;
  fechaFin: string | null;
}

/**
 * Mirrors Wompi's `EnlaceLimitesUso`.
 */
export interface PaymentLinkUsageLimits {
  cantidadMaximaPagosExitosos: number | null;
  cantidadMaximaPagosFallidos: number | null;
}

/**
 * Mirrors Wompi's `EnlacePagoOutputDto`, returned by
 * PUT /EnlacePago/{id}/activar and PUT /EnlacePago/{id}/desactivar.
 */
export interface PaymentLinkOutput {
  idAplicativo: string | null;
  /**
   * Merchant link identifier: the API stores the `identificadorEnlaceComercio`
   * sent at creation time in this field (verified 2026-09-27). Read it here
   * before calling `update()`, which requires that identifier.
   */
  nombreEnlace: string | null;
  monto: number | null;
  nombreProducto: string | null;
  usable: boolean;
  transaccionCompra: TransactionOutput;
  cantidadIntentoPagoFallidos: number;
  formaPago: PaymentLinkPaymentMethods;
  infoProducto: PaymentLinkProductInfo;
  configuracion: PaymentLinkConfig;
  cantidadMaximaCuotas: number | null;
  transacciones: TransactionOutput[] | null;
  nombreAplicativo: string | null;
  cantidadPagosExitosos: number;
  imagenes: PaymentLinkImage[] | null;
  vigencia: PaymentLinkValidity;
  limitesDeUso: PaymentLinkUsageLimits;
  datosAdicionales: Record<string, unknown> | null;
  idGrupoTarjetas: string | null;
  idEnlace: number;
  urlQrCodeEnlace: string | null;
  urlEnlace: string | null;
  estaProductivo: boolean;
  urlEnlaceLargo: string | null;
}
