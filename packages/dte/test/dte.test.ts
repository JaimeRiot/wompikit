import { describe, expect, it } from "vitest";
import {
  buildCreditoFiscal,
  buildDteFromWompiTransaction,
  buildFacturaElectronica,
  calculateItemTaxes,
  type DteEmisor,
  type DteReceptor,
  generateControlNumber,
  generateGenerationCode,
  isValidControlNumber,
  numeroALetras,
  validateDte,
} from "../src/index.js";

const mockEmisor: DteEmisor = {
  nit: "06140101901021",
  nrc: "234567-8",
  nombre: "Acme Payments Central America S.A. de C.V.",
  codActividad: "62010",
  descActividad: "Actividades de programación informática",
  direccion: {
    departamento: "06", // San Salvador
    municipio: "14",
    complemento: "Colonia Escalón, Calle El Mirador #123",
  },
  telefono: "2222-3333",
  correo: "facturacion@acmepayments.sv",
};

const mockReceptor: DteReceptor = {
  tipoDocumento: "13", // DUI
  numDocumento: "04829102-3",
  nombre: "Carlos Roberto Mendoza",
  correo: "carlos.mendoza@gmail.com",
  telefono: "7888-9999",
  direccion: {
    departamento: "06",
    municipio: "14",
    complemento: "Residencial San Luis, Pol. B #5",
  },
};

describe("@wompikit/dte (Hacienda El Salvador)", () => {
  describe("Control Number & Generation Code", () => {
    it("generates exactly 31-character DTE control number", () => {
      const num = generateControlNumber("01", "M001", "P001", 1);
      expect(num).toBe("DTE-01-M001P001-000000000000001");
      expect(num.length).toBe(31);
      expect(isValidControlNumber(num)).toBe(true);
    });

    it("pads shorter and truncates longer parameters cleanly", () => {
      const num = generateControlNumber("03", "1", "2", 42);
      expect(num).toBe("DTE-03-00010002-000000000000042");
      expect(num.length).toBe(31);
    });

    it("generates 36-character UUID v4 in uppercase", () => {
      const code = generateGenerationCode();
      expect(code.length).toBe(36);
      expect(code).toMatch(/^[A-F0-9]{8}-[A-F0-9]{4}-4[A-F0-9]{3}-[89AB][A-F0-9]{3}-[A-F0-9]{12}$/);
    });
  });

  describe("Spanish Financial Number to Words (totalLetras)", () => {
    it("converts amounts to official words required by Hacienda", () => {
      expect(numeroALetras(100.0)).toBe("CIEN DOLARES CON 00/100 USD");
      expect(numeroALetras(1.0)).toBe("UN DOLAR CON 00/100 USD");
      expect(numeroALetras(125.5)).toBe("CIENTO VEINTICINCO DOLARES CON 50/100 USD");
      expect(numeroALetras(1520.25)).toBe("UN MIL QUINIENTOS VEINTE DOLARES CON 25/100 USD");
    });
  });

  describe("Tax Calculation with Integer Cents", () => {
    it("calculates IVA included (Factura 01) without rounding error", () => {
      const calc = calculateItemTaxes({
        cantidad: 1,
        precioUni: 113.0,
        esIvaIncluido: true,
      });

      expect(calc.ventaGravada).toBe(100.0);
      expect(calc.ivaItem).toBe(13.0);
      expect(calc.subtotal).toBe(113.0);
    });

    it("calculates IVA on top (Crédito Fiscal 03)", () => {
      const calc = calculateItemTaxes({
        cantidad: 2,
        precioUni: 50.0,
        esIvaIncluido: false,
      });

      expect(calc.ventaGravada).toBe(100.0);
      expect(calc.ivaItem).toBe(13.0);
      expect(calc.subtotal).toBe(100.0);
    });
  });

  describe("Document Builders & Zod Schema Validation", () => {
    it("builds a compliant Factura Electrónica (01) that passes schema validation", () => {
      const dte = buildFacturaElectronica({
        emisor: mockEmisor,
        receptor: mockReceptor,
        items: [
          {
            descripcion: "Suscripción Anual Plataforma SaaS",
            precioUni: 113.0,
            cantidad: 1,
            tipoItem: 2,
          },
        ],
        options: {
          correlativo: 100,
          formaPagoCodigo: "02", // Tarjeta
          referenciaPago: "wtx_sv_883910",
        },
      });

      expect(dte.identificacion.tipoDte).toBe("01");
      expect(dte.identificacion.numeroControl).toBe("DTE-01-M001P001-000000000000100");
      expect(dte.resumen.totalPagar).toBe(113.0);
      expect(dte.resumen.totalLetras).toBe("CIENTO TRECE DOLARES CON 00/100 USD");
      expect(dte.resumen.pagos[0]?.referencia).toBe("wtx_sv_883910");

      const validation = validateDte(dte);
      expect(validation.success).toBe(true);
    });

    it("builds a compliant Crédito Fiscal (03)", () => {
      const dte = buildCreditoFiscal({
        emisor: mockEmisor,
        receptor: {
          ...mockReceptor,
          tipoDocumento: "36", // NIT
          numDocumento: "06140505951012",
          nrc: "98765-4",
          codActividad: "70200",
          descActividad: "Actividades de consultoría de gestión",
        },
        items: [
          {
            descripcion: "Servicio de Integración Pasarela Wompi",
            precioUni: 200.0,
            cantidad: 1,
            tipoItem: 2,
          },
        ],
        options: {
          correlativo: 101,
        },
      });

      expect(dte.identificacion.tipoDte).toBe("03");
      expect(dte.resumen.totalGravada).toBe(200.0);
      expect(dte.resumen.totalIva).toBe(26.0);
      expect(dte.resumen.totalPagar).toBe(226.0);

      const validation = validateDte(dte);
      expect(validation.success).toBe(true);
    });

    it("builds a DTE directly from a Wompi transaction payload", () => {
      const dte = buildDteFromWompiTransaction({
        transaction: {
          idTransaccion: "wtx_live_992819",
          monto: 120.0,
          moneda: "USD",
          nombreProducto: "Terminal Mpos Bluetooth Wompi",
          cliente: {
            nombre: "Mario Estrada",
            email: "mario@pyme.sv",
            telefono: "+50371112222",
            documento: "05123456-7",
          },
        },
        emisor: mockEmisor,
      });

      expect(dte.identificacion.tipoDte).toBe("01");
      expect(dte.receptor.nombre).toBe("Mario Estrada");
      expect(dte.resumen.totalPagar).toBe(120.0);
      expect(dte.resumen.pagos[0]?.referencia).toBe("wtx_live_992819");

      const validation = validateDte(dte);
      expect(validation.success).toBe(true);
    });
  });
});
