import { generateControlNumber, generateGenerationCode } from "./control-number.js";
import { calculateItemTaxes, numeroALetras, toCents, toDecimal } from "./taxes.js";
import type {
  DteCuerpoItem,
  DteDocument,
  DteEmisor,
  DteIdentificacion,
  DtePago,
  DteReceptor,
  DteResumen,
  TipoDte,
} from "./types.js";

export interface ItemBuildInput {
  descripcion: string;
  precioUni: number;
  cantidad?: number | undefined;
  codigo?: string | undefined;
  tipoItem?: 1 | 2 | 3 | 4 | undefined;
  montoDescu?: number | undefined;
  tipoVenta?: "gravada" | "exenta" | "no_sujeta" | undefined;
}

export interface BuildDteOptions {
  ambiente?: "00" | "01" | undefined;
  casaMatriz?: string | undefined;
  puntoVenta?: string | undefined;
  correlativo?: number | undefined;
  fechaEmision?: Date | undefined;
  referenciaPago?: string | undefined;
  formaPagoCodigo?: string | undefined; // "02" = Tarjeta, "03" = Transferencia
}

export interface BuildFacturaInput {
  emisor: DteEmisor;
  receptor: DteReceptor;
  items: ItemBuildInput[];
  options?: BuildDteOptions | undefined;
}

export function buildFacturaElectronica(input: BuildFacturaInput): DteDocument {
  return buildDteInternal({
    ...input,
    tipoDte: "01",
    esIvaIncluido: true,
  });
}

export function buildCreditoFiscal(input: BuildFacturaInput): DteDocument {
  return buildDteInternal({
    ...input,
    tipoDte: "03",
    esIvaIncluido: false,
  });
}

export interface WompiTransactionDteInput {
  transaction: {
    idTransaccion: string;
    monto: number;
    moneda?: string | undefined;
    nombreProducto?: string | undefined;
    descripcion?: string | undefined;
    formaPago?: string | undefined;
    fechaTransaccion?: string | undefined;
    cliente?:
      | {
          nombre?: string | undefined;
          email?: string | undefined;
          telefono?: string | undefined;
          documento?: string | undefined;
        }
      | undefined;
  };
  emisor: DteEmisor;
  receptorOverride?: Partial<DteReceptor> | undefined;
  options?: BuildDteOptions | undefined;
}

export function buildDteFromWompiTransaction(input: WompiTransactionDteInput): DteDocument {
  const tx = input.transaction;

  const receptor: DteReceptor = {
    tipoDocumento: "13", // Default to DUI if consumer
    numDocumento: tx.cliente?.documento || "00000000-0",
    nombre: tx.cliente?.nombre || "Consumidor Final",
    correo: tx.cliente?.email || "factura@comercio.sv",
    telefono: tx.cliente?.telefono,
    ...input.receptorOverride,
  };

  const item: ItemBuildInput = {
    descripcion: tx.nombreProducto || tx.descripcion || "Compra Wompi",
    precioUni: tx.monto,
    cantidad: 1,
    tipoItem: 2, // Servicios
  };

  return buildFacturaElectronica({
    emisor: input.emisor,
    receptor,
    items: [item],
    options: {
      referenciaPago: tx.idTransaccion,
      formaPagoCodigo: "02", // Tarjeta
      ...input.options,
    },
  });
}

function buildDteInternal(
  input: BuildFacturaInput & { tipoDte: TipoDte; esIvaIncluido: boolean }
): DteDocument {
  const { emisor, receptor, items, options = {}, tipoDte, esIvaIncluido } = input;
  const now = options.fechaEmision ?? new Date();

  const fecEmi = now.toISOString().split("T")[0] as string;
  const horEmi = now.toTimeString().split(" ")[0] as string;

  const casaMatriz = options.casaMatriz ?? "M001";
  const puntoVenta = options.puntoVenta ?? "P001";
  const correlativo = options.correlativo ?? 1;

  const identificacion: DteIdentificacion = {
    version: tipoDte === "01" ? 1 : 3,
    ambiente: options.ambiente ?? "00",
    tipoDte,
    numeroControl: generateControlNumber(tipoDte, casaMatriz, puntoVenta, correlativo),
    codigoGeneracion: generateGenerationCode(),
    tipoModelo: 1, // Previo
    tipoOperacion: 1, // Normal
    fecEmi,
    horEmi,
    tipoMoneda: "USD",
  };

  let totalGravadaCents = 0;
  let totalExentaCents = 0;
  let totalNoSujCents = 0;
  let totalIvaCents = 0;
  let totalDescuCents = 0;

  const cuerpoDocumento: DteCuerpoItem[] = items.map((item, index) => {
    const calc = calculateItemTaxes({
      cantidad: item.cantidad ?? 1,
      precioUni: item.precioUni,
      descuento: item.montoDescu,
      tipoVenta: item.tipoVenta,
      esIvaIncluido,
    });

    totalGravadaCents += toCents(calc.ventaGravada);
    totalExentaCents += toCents(calc.ventaExenta);
    totalNoSujCents += toCents(calc.ventaNoSuj);
    totalIvaCents += toCents(calc.ivaItem);
    totalDescuCents += toCents(calc.montoDescu);

    return {
      numItem: index + 1,
      tipoItem: item.tipoItem ?? 1,
      cantidad: calc.cantidad,
      codigo: item.codigo,
      uniMedida: 59, // Unidad
      descripcion: item.descripcion,
      precioUni: calc.precioUni,
      montoDescu: calc.montoDescu,
      ventaNoSuj: calc.ventaNoSuj,
      ventaExenta: calc.ventaExenta,
      ventaGravada: calc.ventaGravada,
      tributos: tipoDte === "03" ? ["20"] : null,
      ivaItem: calc.ivaItem,
    };
  });

  const subTotalVentas = toDecimal(totalGravadaCents + totalExentaCents + totalNoSujCents);

  let totalPagarCents = 0;
  if (esIvaIncluido) {
    totalPagarCents = totalGravadaCents + totalIvaCents + totalExentaCents + totalNoSujCents;
  } else {
    // In Crédito Fiscal, total = gravada + IVA + exenta + noSuj
    totalPagarCents = totalGravadaCents + totalIvaCents + totalExentaCents + totalNoSujCents;
  }

  const totalPagar = toDecimal(totalPagarCents);
  const totalLetras = numeroALetras(totalPagar);

  const pagos: DtePago[] = [
    {
      codigo: options.formaPagoCodigo ?? "02",
      montoPago: totalPagar,
      referencia: options.referenciaPago,
    },
  ];

  const tributos =
    totalIvaCents > 0
      ? [
          {
            codigo: "20",
            descripcion: "Impuesto al Valor Agregado 13%",
            valor: toDecimal(totalIvaCents),
          },
        ]
      : null;

  const resumen: DteResumen = {
    totalNoSuj: toDecimal(totalNoSujCents),
    totalExenta: toDecimal(totalExentaCents),
    totalGravada: toDecimal(totalGravadaCents),
    subTotalVentas,
    descuNoSuj: 0,
    descuExenta: 0,
    descuGravada: toDecimal(totalDescuCents),
    porcentajeDescuento: 0,
    totalDescu: toDecimal(totalDescuCents),
    tributos,
    subTotal: subTotalVentas,
    ivaRete1: 0,
    reteRenta: 0,
    montoTotalOperacion: totalPagar,
    totalNoGravado: 0,
    totalPagar,
    totalLetras,
    totalIva: toDecimal(totalIvaCents),
    saldoFavor: 0,
    condicionOperacion: 1, // Contado
    pagos,
  };

  return {
    identificacion,
    emisor,
    receptor,
    cuerpoDocumento,
    resumen,
  };
}
