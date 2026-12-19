/**
 * Types for Wompi Mpos Terminal Management and Processing (/Mpos, /TransaccionCompra/Mpos).
 */

/**
 * Mirrors Wompi's `WompiMposOutput` (GET /Mpos).
 */
export interface WompiMposOutput {
  mposId: string | null;
  friendlyName: string | null;
  assignmentDate: string | null;
  state: boolean;
}

/**
 * Mirrors Wompi's `SolicitarMposDto` (POST /Mpos/Solicitar).
 */
export interface RequestMposInput {
  nombre: string;
  email: string;
  celular: string;
  direccionEntrega: string;
  idDepartamento: number;
  idMunicipio: number;
  requiereCreditoFiscal?: boolean;
  nombreRazonSocial?: string | null;
  numeroRegistro?: string | null;
  giro?: string | null;
  mpos?: string[] | null;
}

/**
 * Mirrors Wompi's `RequestedMposData`.
 */
export interface RequestedMposData {
  friendlyName: string | null;
}

/**
 * Mirrors Wompi's `SolicitarMposOutput` (POST /Mpos/Solicitar).
 */
export interface RequestMposResponse {
  paymentUrl: string | null;
  requestedMposData: RequestedMposData[] | null;
}

/**
 * Mirrors Wompi's `RegistrarMposInput` (POST /Mpos/Registrar).
 */
export interface RegisterMposInput {
  mposId: string;
  friendlyName: string;
}

/**
 * Mirrors Wompi's `RegistrarMposOutput` (POST /Mpos/Registrar).
 */
export interface RegisterMposResponse {
  mposId: string | null;
  friendlyName: string | null;
}

/**
 * Values accepted by `POST /TransaccionCompra/Mpos` for `tipoTransaccion`.
 *
 * `docs.wompi.sv/metodos-api/crear-transaccion-compra-mpos` states the field is
 * **required** and that only `4` (MPosChip) and `5` (MPosContactless) are
 * valid — the `0` that appears in the JSON examples is a schema placeholder,
 * not an accepted value. The wider {@link MposTransactionType} is kept for
 * responses, where the API may echo any `POSExterno` value.
 */
export type MposTransactionInputType = 4 | 5;

/**
 * Mirrors Wompi's `CrearTransaccionCompraMposDto` (POST /TransaccionCompra/Mpos).
 */
export interface CreateMposTransactionInput {
  idAplicativo?: string | null;
  tlv: string;
  posId: string;
  /** Required by the API: `4` MPosChip or `5` MPosContactless. */
  tipoTransaccion: MposTransactionInputType;
  datosAdicionales?: Record<string, string> | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionCompraBandaMposDto` (POST /TransaccionCompra/Mpos/Banda).
 */
export interface CreateBandaTransactionInput {
  idAplicativo?: string | null;
  posId: string;
  numeroTarjeta: string;
  mesVencimiento: number;
  anioVencimiento: number;
  monto: number;
  tarjetaBan: string;
  llaveTarjetaBan: string;
  datosAdicionales?: Record<string, string> | null;
}

/**
 * Mirrors Wompi's `CrearTransaccionCompraMposOutput` (POST /TransaccionCompra/Mpos).
 */
export interface MposTransactionOutput {
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  tipoTransaccion?: MposTransactionType | null;
  monto: number;
  fechaTransaccion: string | null;
  confirmacionTransaccionTarjetaEmv: string | null;
  tarjetaParcial: string | null;
  marca: string | null;
  tsi: string | null;
  aid: string | null;
  rrn: string | null;
}

/**
 * Numeric `POSExterno` enum declared by the Wompi OpenAPI spec. Wompi
 * documents `4` = MPosChip and `5` = MPosContactless for Mpos transactions.
 */
export type MposTransactionType = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/**
 * Mirrors Wompi's `CrearTransaccionCompraBandaMposOutput` (POST /TransaccionCompra/Mpos/Banda).
 */
export interface MposBandaTransactionOutput {
  idTransaccion: string | null;
  esReal: boolean;
  esAprobada: boolean;
  codigoAutorizacion: string | null;
  mensaje: string | null;
  tipoTransaccion?: MposTransactionType | null;
  monto: number;
  fechaTransaccion: string | null;
}

/**
 * Input for POST /TransaccionCompra/Mpos/{idTransaccion}/enviar-comprobante.
 * The body mirrors Wompi's `TransaccionMposComprabanteDto` (`{ email }`);
 * `idTransaccion` travels in the path.
 */
export interface SendMposReceiptInput {
  idTransaccion: string;
  email: string;
}

/**
 * Input for POST /TransaccionCompra/Mpos/{idTransaccion}/firma.
 * The signature image is uploaded as `multipart/form-data` in the `file` field.
 */
export interface AddSignatureInput {
  idTransaccion: string;
  file: Blob;
}

/**
 * Mirrors Wompi's `TransaccionMposFirmaOutput`.
 */
export interface AddSignatureResponse {
  urlFirma: string | null;
}
