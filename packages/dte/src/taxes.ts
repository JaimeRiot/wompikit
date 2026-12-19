/**
 * Precision integer cents tax calculations for El Salvador Hacienda DTE.
 */

export interface ItemCalculationInput {
  cantidad: number;
  precioUni: number; // in USD
  descuento?: number | undefined; // in USD
  tipoVenta?: "gravada" | "exenta" | "no_sujeta" | undefined;
  esIvaIncluido?: boolean | undefined; // True for Factura (01), False for Crédito Fiscal (03)
}

export interface ItemTaxCalculation {
  cantidad: number;
  precioUni: number;
  montoDescu: number;
  ventaGravada: number;
  ventaExenta: number;
  ventaNoSuj: number;
  ivaItem: number;
  subtotal: number;
}

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function toDecimal(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function calculateItemTaxes(input: ItemCalculationInput): ItemTaxCalculation {
  const cantidad = Math.max(1, input.cantidad);
  const tipoVenta = input.tipoVenta ?? "gravada";
  const esIvaIncluido = input.esIvaIncluido ?? true;

  const totalItemCents = toCents(input.precioUni) * cantidad;
  const descuCents = input.descuento ? toCents(input.descuento) : 0;
  const netItemCents = Math.max(0, totalItemCents - descuCents);

  let ventaGravada = 0;
  let ventaExenta = 0;
  let ventaNoSuj = 0;
  let ivaItem = 0;

  if (tipoVenta === "gravada") {
    if (esIvaIncluido) {
      // In Factura Electrónica, precioUni includes 13% IVA
      // Net base = total / 1.13
      const baseCents = Math.round(netItemCents / 1.13);
      const ivaCents = netItemCents - baseCents;
      ventaGravada = toDecimal(baseCents);
      ivaItem = toDecimal(ivaCents);
    } else {
      // In Crédito Fiscal, precioUni is net, IVA is added on top
      ventaGravada = toDecimal(netItemCents);
      ivaItem = toDecimal(Math.round(netItemCents * 0.13));
    }
  } else if (tipoVenta === "exenta") {
    ventaExenta = toDecimal(netItemCents);
  } else {
    ventaNoSuj = toDecimal(netItemCents);
  }

  const subtotal = toDecimal(netItemCents);

  return {
    cantidad,
    precioUni: input.precioUni,
    montoDescu: toDecimal(descuCents),
    ventaGravada,
    ventaExenta,
    ventaNoSuj,
    ivaItem,
    subtotal,
  };
}

/**
 * Converts a numeric amount to Spanish currency words for Hacienda SV totalLetras field.
 * Example: 125.50 -> "CIENTO VEINTICINCO DOLARES CON 50/100 USD"
 */
export function numeroALetras(amount: number): string {
  const cents = Math.round((Math.abs(amount) % 1) * 100);
  const integerPart = Math.floor(Math.abs(amount));

  const centsString = String(cents).padStart(2, "0");

  if (integerPart === 0) {
    return `CERO DOLARES CON ${centsString}/100 USD`;
  }

  const units = ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE"];
  const teens = [
    "DIEZ",
    "ONCE",
    "DOCE",
    "TRECE",
    "CATORCE",
    "QUINCE",
    "DIECISEIS",
    "DIECISIETE",
    "DIECIOCHO",
    "DIECINUEVE",
  ];
  const tens = [
    "",
    "",
    "VEINTE",
    "TREINTA",
    "CUARENTA",
    "CINCUENTA",
    "SESENTA",
    "SETENTA",
    "OCHENTA",
    "NOVENTA",
  ];
  const hundreds = [
    "",
    "CIENTO",
    "DOSCIENTOS",
    "TRESCIENTOS",
    "CUATROCIENTOS",
    "QUINIENTOS",
    "SEISCIENTOS",
    "SETECIENTOS",
    "OCHOCIENTOS",
    "NOVECIENTOS",
  ];

  function convertGroup(n: number): string {
    let output = "";
    if (n === 100) return "CIEN";

    const h = Math.floor(n / 100);
    const t = Math.floor((n % 100) / 10);
    const u = n % 10;

    if (h > 0) output += `${hundreds[h]} `;

    if (t === 1) {
      output += `${teens[u]} `;
    } else if (t === 2 && u > 0) {
      output += `VEINTI${units[u]} `;
    } else {
      if (t > 0) output += `${tens[t]} `;
      if (t > 2 && u > 0) output += "Y ";
      if (u > 0) output += `${units[u]} `;
    }

    return output.trim();
  }

  let words = "";

  const millions = Math.floor(integerPart / 1000000);
  const thousands = Math.floor((integerPart % 1000000) / 1000);
  const remainder = integerPart % 1000;

  if (millions > 0) {
    words += millions === 1 ? "UN MILLON " : `${convertGroup(millions)} MILLONES `;
  }

  if (thousands > 0) {
    words += thousands === 1 ? "UN MIL " : `${convertGroup(thousands)} MIL `;
  }

  if (remainder > 0) {
    words += `${convertGroup(remainder)} `;
  }

  const dollarWord = integerPart === 1 ? "DOLAR" : "DOLARES";
  return `${words.trim()} ${dollarWord} CON ${centsString}/100 USD`;
}
