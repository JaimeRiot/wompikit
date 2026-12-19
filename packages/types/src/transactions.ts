import type { CantidadCuotas } from "./business.js";
import type { PaginationParams } from "./common.js";

/**
 * Types for Wompi Transactions (/TransaccionCompra).
 */

/**
 * String transaction status as sent by Wompi webhooks (e.g. `ExitosaAprobada`).
 */
export type ResultadoTransaccion = "ExitosaAprobada" | "ExitosaDeclinada" | "Fallida" | "Pendiente";

/**
 * Alias of {@link ResultadoTransaccion} for UI-level status handling.
 */
export type TransactionResult = ResultadoTransaccion;

/**
 * String payment method as sent by Wompi webhooks (`FormaPagoUtilizada`).
 */
export type FormaPago = "PagoNormal" | "Puntos" | "Cuotas" | "Bitcoin" | "QuickPay";

/**
 * Numeric `ResultadoTransaccion` enum declared by the Wompi OpenAPI spec.
 * Wompi documents the values: `0` = ExitosaAprobada, `1` = ExitosaDeclinada,
 * `2` = Fallida.
 */
export type ResultadoTransaccionCode = 0 | 1 | 2;

/**
 * Numeric `FormaPago` enum declared by the Wompi OpenAPI spec.
 */
export type FormaPagoCode = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * `ResultadoTransaccion` as returned by the REST API.
 *
 * DISCREPANCY: the OpenAPI spec declares the field as the integer
 * `ResultadoTransaccion` enum, but the live API serializes it as a string
 * (observed on `GET /TransaccionCompra/{id}`: `"ExitosaAprobada"`). The union
 * keeps both representations valid; normalize with
 * `normalizeResultadoTransaccion` in `@wompikit/react` or a `typeof` check.
 */
export type ResultadoTransaccionApi = ResultadoTransaccion | ResultadoTransaccionCode;

/**
 * `FormaPago` as returned by the REST API. See {@link ResultadoTransaccionApi}
 * for the spec-vs-live serialization discrepancy.
 */
export type FormaPagoApi = FormaPago | FormaPagoCode;

/**
 * Mirrors Wompi's `TarjetaDto`.
 */
export interface CardPaymentDetails {
  numeroTarjeta: string;
  cvv: string;
  mesVencimiento: number;
  anioVencimiento: number;
}

/**
 * Mirrors Wompi's `DatosTarjetaTokenizadaDto`.
 */
export interface TokenizedCardDetails {
  cvv: string;
  token?: string | null;
}

/**
 * Mirrors Wompi's `ConfiguracionTransaccion`.
 */
export interface TransactionConfiguration {
  emailsNotificacion?: string | null;
  urlWebhook?: string | null;
  telefonosNotificacion?: string | null;
  notificarTransaccionCliente?: boolean | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionCompraDto` (POST /TransaccionCompra).
 */
export interface CreateTransactionInput {
  tarjetaCreditoDebido?: CardPaymentDetails | null;
  monto: number;
  emailCliente: string;
  nombreCliente: string;
  formaPago?: FormaPagoCode | null;
  configuracion?: TransactionConfiguration | null;
  datosAdicionales?: Record<string, string> | null;
  cantidadCuotas?: CantidadCuotas | null;
  idExterno?: string | null;
  idGrupoTarjetas?: string | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionCompraOutput` (POST /TransaccionCompra).
 */
export interface CreateTransactionOutput {
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  /**
   * Read as {@link FormaPagoApi}: the spec declares the integer enum, but the
   * live service has been observed serializing this enum as a string on read
   * endpoints (`"PagoNormal"`), so both representations are accepted.
   */
  formaPago: FormaPagoApi;
  monto: number;
  idExterno: string | null;
}

/**
 * Mirrors Wompi's `CrearTransaccion3dsDto` (POST /TransaccionCompra/3Ds).
 *
 * One of `tarjetaCreditoDebido` or `datosTarjetaTokenizada` must be present.
 */
export interface Create3DSTransactionInput {
  tarjetaCreditoDebido?: CardPaymentDetails | null;
  /**
   * Alias of {@link Create3DSTransactionInput.tarjetaCreditoDebido}.
   *
   * Wompi's own docs disagree on the spelling: the request example uses
   * `tarjetaCreditoDebido` while the field table says `tarjetaCreditoDebito`
   * (`docs.wompi.sv/metodos-api/crear-transaccion-compra-3ds`). Both spellings
   * are accepted here, but the SDK always sends `tarjetaCreditoDebido` — the
   * one used by the OpenAPI spec and by `POST /TransaccionCompra`.
   */
  tarjetaCreditoDebito?: CardPaymentDetails | null;
  datosTarjetaTokenizada?: TokenizedCardDetails | null;
  monto: number;
  configuracion?: TransactionConfiguration | null;
  urlRedirect: string;
  nombre: string;
  apellido: string;
  email: string;
  ciudad: string;
  direccion: string;
  idPais: string;
  idRegion: string;
  codigoPostal: string;
  telefono: string;
  datosAdicionales?: Record<string, string> | null;
  idExterno?: string | null;
  idGrupoTarjetas?: string | null;
}

/**
 * Mirrors Wompi's `CrearTransaccion3dsOutputDto` (POST /TransaccionCompra/3Ds).
 * Redirect the payer's browser to `urlCompletarPago3Ds` to finish the challenge.
 */
export interface Create3DSTransactionOutput {
  idTransaccion: string | null;
  esReal: boolean;
  urlCompletarPago3Ds: string | null;
  monto: number;
  idExterno: string | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionTokenizadaSin3DsDto`
 * (POST /TransaccionCompra/TokenizadaSin3Ds).
 *
 * Wompi's public docs state that a tokenized charge requires the CVV of the
 * tokenized card, but the published OpenAPI DTO does not declare a CVV field
 * (it only appears in `DatosTarjetaTokenizadaDto`). The live API accepts and
 * processes it (verified 2026-09-27), so the SDK sends it as required.
 */
export interface CreateTokenizedTransactionInput {
  monto: number;
  emailCliente: string;
  nombreCliente: string;
  tokenTarjeta: string;
  cvv: string;
  configuracion?: TransactionConfiguration | null;
  datosAdicionales?: Record<string, string> | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionTokenizadaSin3DOutput`
 * (POST /TransaccionCompra/TokenizadaSin3Ds).
 */
export interface CreateTokenizedTransactionOutput {
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  monto: number;
}

/**
 * Mirrors Wompi's `DatosBitcoinOutputDto`.
 */
export interface BitcoinData {
  urlQR: string | null;
  qrData: string | null;
  ammountInBitcoins: number;
  ammountInDollars: number;
  fechaVencimiento: string;
}

/**
 * Mirrors Wompi's `DetalleTransaccionCompraOutputDto` (GET /TransaccionCompra/{id}).
 *
 * `resultadoTransaccion` and `formaPago` are typed as {@link ResultadoTransaccionApi}
 * / {@link FormaPagoApi} because the live API serializes both as strings even
 * though the spec declares integer enums.
 */
export interface TransactionDetail {
  datosBitcoin?: BitcoinData | null;
  datosAdicionales?: Record<string, string> | null;
  resultadoTransaccion: ResultadoTransaccionApi;
  fechaTransaccion: string | null;
  montoOriginal: number | null;
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  formaPago: FormaPagoApi;
  monto: number;
  idExterno: string | null;
}

/**
 * Mirrors Wompi's `TransaccionCompraOutputDto` (items of
 * `GET /TransaccionCompra` and `PaymentLinkOutput.transacciones`).
 *
 * Shares the DTO shape of {@link TransactionDetail}, including the
 * string-serialized `resultadoTransaccion` / `formaPago` enums.
 */
export interface TransactionOutput {
  datosAdicionales?: Record<string, unknown> | null;
  resultadoTransaccion: ResultadoTransaccionApi;
  fechaTransaccion: string | null;
  montoOriginal: number | null;
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  formaPago: FormaPagoApi;
  monto: number;
  idExterno: string | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionPagoQrDto` (POST /TransaccionCompra/PagoQr).
 */
export interface CreateQRTransactionInput {
  urlEnlacePago: string;
  datosAdicionales?: Record<string, unknown> | null;
}

/**
 * Mirrors Wompi's `ResultadoTransaccionPagoQr` (POST /TransaccionCompra/PagoQr).
 */
export interface QRTransactionResponse {
  idTransaccion: string | null;
  numeroCuentaBanco: string | null;
  monto: number;
  nombreComercial: string | null;
  razonSocial: string | null;
  nombreAplicativo: string | null;
  producto: string | null;
}

/**
 * Mirrors Wompi's `FinalizarTransaccionPagoQrDto` (PUT /TransaccionCompra/PagoQr/{id}).
 */
export interface FinalizeQRTransactionInput {
  resultadoTransaccion: ResultadoTransaccionCode;
  fechaTransaccion: string;
  codigoAutorizacion?: string | null;
  identificadorTransaccion?: string | null;
  mensajeRespuesta?: string | null;
  datosAdicionales?: Record<string, unknown> | null;
}

export interface CreateBitcoinTransactionInput {
  idAplicativo: string;
  monto: number;
  emailCliente?: string;
  urlRedirect?: string;
}

export interface BitcoinTransactionResponse {
  idTransaccion: string;
  montoUSD: number;
  montoBTC: number;
  direccionWallet: string;
  qrCodeUrl: string;
  fechaExpiracion: string;
}

/**
 * Mirrors Wompi's `CrearTransaccionQuickPayDto` (POST /TransaccionCompra/Quick-pay).
 */
export interface CreateQuickPayTransactionInput {
  monto: number;
  configuracion?: TransactionConfiguration;
  datosAdicionales?: Record<string, unknown> | null;
  idExterno?: string | null;
}

/**
 * Mirrors Wompi's `DatosQuickPayOutputDto`.
 */
export interface QuickPayData {
  urlQR: string | null;
  fechaVencimiento: string;
}

/**
 * Mirrors Wompi's `ResultadoTransaccionQuickPayOutputDto` (POST /TransaccionCompra/Quick-pay).
 */
export interface QuickPayTransactionResponse {
  datosQuickPay: QuickPayData;
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  /** See {@link CreateTransactionOutput.formaPago} for the enum discrepancy. */
  formaPago: FormaPagoApi;
  monto: number;
  idExterno: string | null;
}

/**
 * Filters accepted by `GET /TransaccionCompra`.
 *
 * All optional and documented in
 * `docs.wompi.sv/metodos-api/obtener-transaccion-compra`: date window, amount
 * window, bank account, payment method, result, customer email and business.
 * Note that Wompi exposes **no** `idExterno` filter — only the response field.
 */
export interface TransactionListFilters extends PaginationParams {
  /** `fechaInicio` — start of the date window. */
  fechaInicio?: string | undefined;
  /** `fechaFin` — end of the date window. */
  fechaFin?: string | undefined;
  /** `numeroCuenta` — bank account number. */
  numeroCuenta?: string | undefined;
  /** `formaPago` — `0` PagoNormal, `1` Puntos, `2` Cuotas, `3` Bitcoin, `4` QuickPay. */
  formaPago?: FormaPagoCode | undefined;
  /** `resultadoTransaccion` — `0` aprobada, `1` declinada, `2` fallida. */
  resultadoTransaccion?: ResultadoTransaccionCode | undefined;
  /** `emailCliente` — customer email. */
  emailCliente?: string | undefined;
  /** `idAplicativo` — business to query. */
  idAplicativo?: string | undefined;
  /** `montoInicial` — lower bound of the amount window (USD). */
  montoInicial?: number | undefined;
  /** `montoFinal` — upper bound of the amount window (USD). */
  montoFinal?: number | undefined;
}

/**
 * Numeric `TipoTransferenciaVisa` enum declared by the Wompi OpenAPI spec.
 */
export type VisaDirectTransferType = 0 | 1;

/**
 * Mirrors Wompi's `TarjetaRemitenteDto`.
 */
export interface VisaDirectCardDetails {
  numeroTarjeta: string;
  cvv: string;
  mesVencimiento: number;
  anioVencimiento: number;
}

/**
 * Mirrors Wompi's `RemitenteInputDto`.
 */
export interface VisaDirectSenderInput {
  datosTarjeta: VisaDirectCardDetails;
  nombre: string;
  apellido: string;
  email: string;
  ciudad: string;
  direccion: string;
  idPais: string;
  idRegion: string;
  codigoPostal: string;
  telefono: string;
}

/**
 * Mirrors Wompi's `CrearTransaccionVisaDirectDto` (POST /TransaccionCompra/visa-direct).
 */
export interface CreateVisaDirectTransactionInput {
  remitente: VisaDirectSenderInput;
  configuracion?: TransactionConfiguration | null;
  monto: number;
  datosAdicionales?: Record<string, string> | null;
  idExterno?: string | null;
  idGrupoTarjetas?: string | null;
  urlRedireccion: string;
  tipoTransferenciaVisa: VisaDirectTransferType;
  conceptoPagoVisa: string;
  descripcion?: string | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionVisaDirectOutputDto`.
 */
export interface CreateVisaDirectTransactionOutput {
  idTransaccion: string | null;
  esReal: boolean;
  urlFinalizarTransaccionVisaDirect: string | null;
  monto: number;
  idExterno: string | null;
  idGrupoTarjetas: string | null;
  tipoTransferenciaVisa: VisaDirectTransferType | null;
}

/**
 * Mirrors Wompi's `AnularTransaccionVisaDirectDto`
 * (PUT /TransaccionCompra/visa-direct/{idTransaccion}/anular).
 */
export interface CancelVisaDirectTransactionInput {
  numeroTarjeta: string;
  razonAnulacion?: string | null;
}

/**
 * Shape returned by GET /TransaccionCompra/{idTransaccion}/comprobante.
 *
 * The Wompi OpenAPI spec declares no success response schema for the receipt
 * endpoint, so this type documents the fields the SDK expects.
 */
export interface PaymentReceipt {
  idTransaccion: string;
  numeroComprobante: string;
  fechaEmision: string;
  monto: number;
  comercio: string;
  autorizacion: string;
  formaPago: FormaPago;
  urlPdf?: string;
}
