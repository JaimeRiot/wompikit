import { z } from "zod";

export const dteDireccionSchema = z.object({
  departamento: z.string().length(2),
  municipio: z.string().length(2),
  complemento: z.string().min(1).max(200),
});

export const dteIdentificacionSchema = z.object({
  version: z.number().int().positive(),
  ambiente: z.enum(["00", "01"]),
  tipoDte: z.enum(["01", "03", "11", "14"]),
  numeroControl: z.string().length(31),
  codigoGeneracion: z.string().length(36),
  tipoModelo: z.union([z.literal(1), z.literal(2)]),
  tipoOperacion: z.union([z.literal(1), z.literal(2)]),
  fecEmi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  horEmi: z.string().regex(/^\d{2}:\d{2}:\d{2}$/),
  tipoMoneda: z.literal("USD"),
});

export const dteEmisorSchema = z.object({
  nit: z.string().min(9).max(14),
  nrc: z.string().min(1).max(8),
  nombre: z.string().min(1).max(250),
  codActividad: z.string().min(1).max(6),
  descActividad: z.string().min(1).max(150),
  nombreComercial: z.string().max(150).optional(),
  tipoEstablecimiento: z.string().max(2).optional(),
  direccion: dteDireccionSchema,
  telefono: z.string().min(8).max(30),
  correo: z.string().email(),
});

export const dteReceptorSchema = z.object({
  tipoDocumento: z.enum(["36", "13", "37", "03"]),
  numDocumento: z.string().min(1).max(20),
  nrc: z.string().max(8).optional(),
  nombre: z.string().min(1).max(250),
  codActividad: z.string().max(6).optional(),
  descActividad: z.string().max(150).optional(),
  direccion: dteDireccionSchema.optional(),
  telefono: z.string().max(30).optional(),
  correo: z.string().email().optional(),
});

export const dteCuerpoItemSchema = z.object({
  numItem: z.number().int().positive(),
  tipoItem: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  cantidad: z.number().positive(),
  codigo: z.string().max(25).optional(),
  uniMedida: z.number().int(),
  descripcion: z.string().min(1).max(1000),
  precioUni: z.number().nonnegative(),
  montoDescu: z.number().nonnegative(),
  ventaNoSuj: z.number().nonnegative(),
  ventaExenta: z.number().nonnegative(),
  ventaGravada: z.number().nonnegative(),
  tributos: z.array(z.string()).nullable().optional(),
  ivaItem: z.number().nonnegative(),
});

export const dtePagoSchema = z.object({
  codigo: z.string().length(2),
  montoPago: z.number().positive(),
  referencia: z.string().max(50).optional(),
  periodo: z.number().optional(),
  plazo: z.string().optional(),
});

export const dteResumenSchema = z.object({
  totalNoSuj: z.number().nonnegative(),
  totalExenta: z.number().nonnegative(),
  totalGravada: z.number().nonnegative(),
  subTotalVentas: z.number().nonnegative(),
  descuNoSuj: z.number().nonnegative(),
  descuExenta: z.number().nonnegative(),
  descuGravada: z.number().nonnegative(),
  porcentajeDescuento: z.number().nonnegative(),
  totalDescu: z.number().nonnegative(),
  tributos: z
    .array(
      z.object({
        codigo: z.string(),
        descripcion: z.string(),
        valor: z.number(),
      })
    )
    .nullable()
    .optional(),
  subTotal: z.number().nonnegative(),
  ivaRete1: z.number().nonnegative(),
  reteRenta: z.number().nonnegative(),
  montoTotalOperacion: z.number().nonnegative(),
  totalNoGravado: z.number().nonnegative(),
  totalPagar: z.number().nonnegative(),
  totalLetras: z.string().min(1),
  totalIva: z.number().nonnegative(),
  saldoFavor: z.number().nonnegative(),
  condicionOperacion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  pagos: z.array(dtePagoSchema),
});

export const dteDocumentSchema = z.object({
  identificacion: dteIdentificacionSchema,
  emisor: dteEmisorSchema,
  receptor: dteReceptorSchema,
  cuerpoDocumento: z.array(dteCuerpoItemSchema).min(1),
  resumen: dteResumenSchema,
  extension: z.record(z.string(), z.unknown()).optional(),
  apendice: z
    .array(
      z.object({
        campo: z.string(),
        etiqueta: z.string(),
        valor: z.string(),
      })
    )
    .optional(),
});

export function validateDte(dte: unknown) {
  return dteDocumentSchema.safeParse(dte);
}
