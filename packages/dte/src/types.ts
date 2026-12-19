export type TipoDte = "01" | "03" | "11" | "14";

export interface DteDireccion {
  departamento: string; // 2 dígitos (ej: "06" San Salvador)
  municipio: string; // 2 dígitos (ej: "14" San Salvador Centro)
  complemento: string; // Dirección exacta
}

export interface DteIdentificacion {
  version: number;
  ambiente: "00" | "01"; // 00 = Pruebas, 01 = Producción (ambiente del DTE, no un host de Wompi)
  tipoDte: TipoDte;
  numeroControl: string; // 31 chars (ej: DTE-01-M001P001-000000000000001)
  codigoGeneracion: string; // UUID v4 mayúsculas (36 chars)
  tipoModelo: 1 | 2; // 1 = Previo, 2 = Diferido
  tipoOperacion: 1 | 2; // 1 = Normal, 2 = Contingencia
  fecEmi: string; // YYYY-MM-DD
  horEmi: string; // HH:mm:ss
  tipoMoneda: "USD";
}

export interface DteEmisor {
  nit: string;
  nrc: string;
  nombre: string;
  codActividad: string; // CIIU 5 dígitos (ej: "62010" Actividades de programación informática)
  descActividad: string;
  nombreComercial?: string | undefined;
  tipoEstablecimiento?: string | undefined;
  direccion: DteDireccion;
  telefono: string;
  correo: string;
}

export interface DteReceptor {
  tipoDocumento: "36" | "13" | "37" | "03"; // 36 = NIT, 13 = DUI, 37 = Otro, 03 = Pasaporte
  numDocumento: string;
  nrc?: string | undefined;
  nombre: string;
  codActividad?: string | undefined;
  descActividad?: string | undefined;
  direccion?: DteDireccion | undefined;
  telefono?: string | undefined;
  correo?: string | undefined;
}

export interface DteTributoItem {
  codigo: string;
  descripcion: string;
  valor: number;
}

export interface DteCuerpoItem {
  numItem: number;
  tipoItem: 1 | 2 | 3 | 4; // 1 = Bienes, 2 = Servicios
  cantidad: number;
  codigo?: string | undefined;
  uniMedida: number; // 59 = Unidad, 99 = Otra
  descripcion: string;
  precioUni: number;
  montoDescu: number;
  ventaNoSuj: number;
  ventaExenta: number;
  ventaGravada: number;
  tributos?: string[] | null | undefined;
  ivaItem: number;
}

export interface DtePago {
  codigo: string; // "01" = Billetes/monedas, "02" = Tarjeta débito/crédito, "03" = Transferencia
  montoPago: number;
  referencia?: string | undefined;
  periodo?: number | undefined;
  plazo?: string | undefined;
}

export interface DteResumen {
  totalNoSuj: number;
  totalExenta: number;
  totalGravada: number;
  subTotalVentas: number;
  descuNoSuj: number;
  descuExenta: number;
  descuGravada: number;
  porcentajeDescuento: number;
  totalDescu: number;
  tributos?: DteTributoItem[] | null | undefined;
  subTotal: number;
  ivaRete1: number;
  reteRenta: number;
  montoTotalOperacion: number;
  totalNoGravado: number;
  totalPagar: number;
  totalLetras: string;
  totalIva: number;
  saldoFavor: number;
  condicionOperacion: 1 | 2 | 3; // 1 = Contado, 2 = Crédito, 3 = Otro
  pagos: DtePago[];
}

export interface DteDocument {
  identificacion: DteIdentificacion;
  emisor: DteEmisor;
  receptor: DteReceptor;
  cuerpoDocumento: DteCuerpoItem[];
  resumen: DteResumen;
  extension?: Record<string, unknown> | undefined;
  apendice?: Array<{ campo: string; etiqueta: string; valor: string }> | undefined;
}
