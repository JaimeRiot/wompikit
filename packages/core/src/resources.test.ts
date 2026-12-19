import { describe, expect, it, vi } from "vitest";
import { WompiError, WompiErrorCode } from "./errors.js";
import type { HttpClient } from "./http.js";
import { AccountResource } from "./resources/account.js";
import { BitcoinResource } from "./resources/bitcoin.js";
import { BusinessResource } from "./resources/business.js";
import { IsoRegionsResource } from "./resources/iso-regions.js";
import { MposResource } from "./resources/mpos.js";
import { PaymentLinksResource } from "./resources/payment-links.js";
import { QrResource } from "./resources/qr.js";
import { QuickPayResource } from "./resources/quick-pay.js";
import { ReceiptsResource } from "./resources/receipts.js";
import { RecurringResource } from "./resources/recurring.js";
import { StatisticsResource } from "./resources/stats.js";
import { TapOnPhoneResource } from "./resources/tap-on-phone.js";
import { TokenizationResource } from "./resources/tokenization.js";
import { TransactionsResource } from "./resources/transactions.js";

function createMockHttp() {
  const request = vi
    .fn()
    .mockImplementation(async (method: string, path: string, init?: unknown) => {
      return { ok: true, method, path, init };
    });
  return { request } as unknown as HttpClient & { request: ReturnType<typeof vi.fn> };
}

describe("Resources Integration & Coverage Suite", () => {
  it("exercises AccountResource methods and validations", async () => {
    const http = createMockHttp();
    const account = new AccountResource(http);

    await account.get();
    expect(http.request).toHaveBeenCalledWith("GET", "/Cuenta", expect.anything());

    await account.delete();
    expect(http.request).toHaveBeenCalledWith("DELETE", "/Cuenta", expect.anything());

    await account.updateAddress("cta_123", {
      idDepartamento: 1,
      idMunicipio: 2,
      urbanizacion: "Colonia Escalón",
      calle: "Calle El Mirador",
      local: "Casa 10",
    });
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/Cuenta/cta_123/Direccion",
      expect.objectContaining({
        body: {
          idDepartamento: 1,
          idMunicipio: 2,
          urbanizacion: "Colonia Escalón",
          calle: "Calle El Mirador",
          local: "Casa 10",
        },
      })
    );

    // Validation failure
    await expect(
      account.updateAddress("cta_123", {
        idDepartamento: -1,
        idMunicipio: -1,
        urbanizacion: "",
        calle: "",
        local: "",
      })
    ).rejects.toThrow(WompiError);
    await expect(
      account.updateAddress("", {
        idDepartamento: 1,
        idMunicipio: 2,
        urbanizacion: "Colonia Escalón",
        calle: "Calle El Mirador",
        local: "Casa 10",
      })
    ).rejects.toThrow(WompiError);
  });

  it("exercises PaymentLinksResource methods and validations", async () => {
    const http = createMockHttp();
    const links = new PaymentLinksResource(http);

    await links.create({
      nombreProducto: "Curso de TypeScript",
      monto: 49.0,
      identificadorEnlaceComercio: "ORD-2026-0001",
      infoProducto: { descripcionProducto: "Acceso de por vida" },
      configuracion: { urlRedirect: "https://example.com/gracias" },
      limitesDeUso: { cantidadMaximaPagosExitosos: 100 },
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/EnlacePago",
      expect.objectContaining({
        body: expect.objectContaining({
          monto: 49.0,
          infoProducto: { descripcionProducto: "Acceso de por vida" },
          configuracion: { urlRedirect: "https://example.com/gracias" },
        }),
      })
    );

    await links.list({ page: 1, pageSize: 10 });
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/EnlacePago",
      expect.objectContaining({ query: { PaginaActual: 1, CantidadPorPagina: 10 } })
    );

    // Every documented filter is forwarded; unset ones are omitted.
    await links.list({
      page: 2,
      pageSize: 5,
      fechaInicioVigencia: "2026-01-01T00:00:00Z",
      fechaFinVigencia: "2026-12-31T00:00:00Z",
      nombre: "Curso",
      idAplicativo: "app_1",
      activo: true,
      ids: [1, 2, 3],
    });
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/EnlacePago",
      expect.objectContaining({
        query: {
          PaginaActual: 2,
          CantidadPorPagina: 5,
          FechaInicioVigencia: "2026-01-01T00:00:00Z",
          FechaFinVigencia: "2026-12-31T00:00:00Z",
          Nombre: "Curso",
          IdAplicativo: "app_1",
          Activo: true,
          Ids: "1,2,3",
        },
      })
    );

    await links.get("link_123");
    expect(http.request).toHaveBeenCalledWith("GET", "/EnlacePago/link_123", expect.anything());

    await links.getById("link_123");
    expect(http.request).toHaveBeenCalledWith("GET", "/EnlacePago/link_123", expect.anything());

    // `EditarEnlaceDto` requires `nombreProducto` and
    // `identificadorEnlaceComercio` (the API rejects a partial body), so the
    // update body is forwarded with both.
    await links.update("link_123", {
      nombreProducto: "Actualizado",
      identificadorEnlaceComercio: "curso-ts-2026",
      monto: 59.0,
    });
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/EnlacePago/link_123",
      expect.objectContaining({
        body: expect.objectContaining({
          nombreProducto: "Actualizado",
          identificadorEnlaceComercio: "curso-ts-2026",
          monto: 59.0,
        }),
      })
    );

    await links.activate("link_123");
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/EnlacePago/link_123/activar",
      expect.anything()
    );

    await links.deactivate("link_123");
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/EnlacePago/link_123/desactivar",
      expect.anything()
    );

    // Wompi expects multipart/form-data with a binary `imagen` part, not the
    // legacy `{ imagenBase64 }` JSON body. `esPrincipal` goes in the query.
    await links.addImage("link_123", "base64image", { esPrincipal: true });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/EnlacePago/link_123/imagen",
      expect.objectContaining({
        body: expect.any(FormData),
        query: { esPrincipal: true },
      })
    );

    // Raw bytes are accepted as well, and no `esPrincipal` means no query.
    await links.addImage("link_123", new Uint8Array([1, 2, 3]));
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/EnlacePago/link_123/imagen",
      expect.objectContaining({ body: expect.any(FormData), query: undefined })
    );

    await links.removeImage("link_123");
    expect(http.request).toHaveBeenCalledWith(
      "DELETE",
      "/EnlacePago/link_123/imagen",
      expect.anything()
    );

    // Validation throws
    await expect(links.create({ nombreProducto: "", monto: 10 })).rejects.toThrow(WompiError);
    await expect(links.create({ nombreProducto: "X", monto: 0.001 })).rejects.toThrow(WompiError);
    // A residual `precio` (cents) must fail loudly instead of being stripped
    // by zod and then ignored by Wompi (which created `monto: null` links).
    await expect(
      links.create({
        nombreProducto: "Curso",
        monto: 49,
        precio: 4900,
      } as unknown as Parameters<typeof links.create>[0])
    ).rejects.toThrow(WompiError);
    await expect(links.get("")).rejects.toThrow(WompiError);
    await expect(
      links.update("", { nombreProducto: "X", identificadorEnlaceComercio: "id-1" })
    ).rejects.toThrow(WompiError);
    await expect(links.activate("")).rejects.toThrow(WompiError);
    await expect(links.deactivate("")).rejects.toThrow(WompiError);
    await expect(links.addImage("", "")).rejects.toThrow(WompiError);
    await expect(links.removeImage("")).rejects.toThrow(WompiError);
  });

  it("exercises TransactionsResource methods and validations", async () => {
    const http = createMockHttp();
    const tx = new TransactionsResource(http);

    await tx.get("tx_123");
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/TransaccionCompra/tx_123",
      expect.anything()
    );

    await tx.getById("tx_123");
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/TransaccionCompra/tx_123",
      expect.anything()
    );

    await tx.list({ page: 1, pageSize: 20 });
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/TransaccionCompra",
      expect.objectContaining({
        query: { PaginaActual: 1, CantidadPorPagina: 20 },
      })
    );

    // Documented filters are forwarded with their exact query names.
    await tx.list({
      fechaInicio: "2026-01-01T00:00:00Z",
      fechaFin: "2026-02-01T00:00:00Z",
      numeroCuenta: "1234567890",
      formaPago: 0,
      resultadoTransaccion: 1,
      emailCliente: "cliente@ejemplo.com",
      idAplicativo: "app_1",
      montoInicial: 10,
      montoFinal: 100,
    });
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/TransaccionCompra",
      expect.objectContaining({
        query: {
          fechaInicio: "2026-01-01T00:00:00Z",
          fechaFin: "2026-02-01T00:00:00Z",
          numeroCuenta: "1234567890",
          formaPago: 0,
          resultadoTransaccion: 1,
          emailCliente: "cliente@ejemplo.com",
          idAplicativo: "app_1",
          montoInicial: 10,
          montoFinal: 100,
        },
      })
    );

    await tx.create({
      tarjetaCreditoDebido: {
        numeroTarjeta: "4111111111111111",
        cvv: "123",
        mesVencimiento: 12,
        anioVencimiento: 2028,
      },
      monto: 25.5,
      emailCliente: "cliente@ejemplo.com",
      nombreCliente: "Ana Pérez",
      formaPago: 0,
    });
    expect(http.request).toHaveBeenCalledWith("POST", "/TransaccionCompra", expect.anything());

    await tx.create3DS({
      tarjetaCreditoDebido: {
        numeroTarjeta: "4111111111111111",
        cvv: "123",
        mesVencimiento: 12,
        anioVencimiento: 2028,
      },
      monto: 25.5,
      urlRedirect: "https://example.com/3ds",
      nombre: "Ana",
      apellido: "Pérez",
      email: "cliente@ejemplo.com",
      ciudad: "San Salvador",
      direccion: "Calle 1, casa 2",
      idPais: "SV",
      idRegion: "SV-SS",
      codigoPostal: "1101",
      telefono: "70000000",
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/3DS",
      expect.objectContaining({
        body: expect.objectContaining({
          urlRedirect: "https://example.com/3ds",
          telefono: "70000000",
        }),
      })
    );

    // 3DS with a tokenized card requires the CVV and no raw card data.
    await tx.create3DS({
      datosTarjetaTokenizada: { token: "tok_123", cvv: "123" },
      monto: 25.5,
      urlRedirect: "https://example.com/3ds",
      nombre: "Ana",
      apellido: "Pérez",
      email: "cliente@ejemplo.com",
      ciudad: "San Salvador",
      direccion: "Calle 1, casa 2",
      idPais: "SV",
      idRegion: "SV-SS",
      codigoPostal: "1101",
      telefono: "70000000",
    });
    expect(http.request).toHaveBeenCalledWith("POST", "/TransaccionCompra/3DS", expect.anything());

    // `tarjetaCreditoDebito` (the spelling used by the docs' field table) is
    // accepted as an alias and normalized to `tarjetaCreditoDebido`.
    await tx.create3DS({
      tarjetaCreditoDebito: {
        numeroTarjeta: "4111111111111111",
        cvv: "123",
        mesVencimiento: 12,
        anioVencimiento: 2028,
      },
      monto: 25.5,
      urlRedirect: "https://example.com/3ds",
      nombre: "Ana",
      apellido: "Pérez",
      email: "cliente@ejemplo.com",
      ciudad: "San Salvador",
      direccion: "Calle 1, casa 2",
      idPais: "SV",
      idRegion: "SV-SS",
      codigoPostal: "1101",
      telefono: "70000000",
    });
    const aliasBody = http.request.mock.calls.at(-1)?.[2] as { body: Record<string, unknown> };
    expect(aliasBody.body.tarjetaCreditoDebido).toEqual({
      numeroTarjeta: "4111111111111111",
      cvv: "123",
      mesVencimiento: 12,
      anioVencimiento: 2028,
    });
    expect(aliasBody.body).not.toHaveProperty("tarjetaCreditoDebito");

    await tx.createTokenized({
      monto: 25.5,
      emailCliente: "cliente@ejemplo.com",
      nombreCliente: "Ana Pérez",
      tokenTarjeta: "tok_123",
      cvv: "123",
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/TokenizadaSin3Ds",
      expect.objectContaining({
        body: expect.objectContaining({ tokenTarjeta: "tok_123", cvv: "123" }),
      })
    );

    const visaDirectInput = {
      remitente: {
        datosTarjeta: {
          numeroTarjeta: "4111111111111111",
          cvv: "123",
          mesVencimiento: 12,
          anioVencimiento: 2028,
        },
        nombre: "Ana",
        apellido: "Pérez",
        email: "cliente@ejemplo.com",
        ciudad: "San Salvador",
        direccion: "Calle 1, casa 2",
        idPais: "SV",
        idRegion: "SV-SS",
        codigoPostal: "1101",
        telefono: "70000000",
      },
      monto: 100,
      urlRedireccion: "https://example.com/visa-direct",
      tipoTransferenciaVisa: 0 as const,
      conceptoPagoVisa: "P2P",
    };
    await tx.createVisaDirect(visaDirectInput);
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/visa-direct",
      expect.objectContaining({ body: expect.objectContaining({ monto: 100 }) })
    );

    await tx.cancelVisaDirect("tx_visa_1", {
      numeroTarjeta: "4111111111111111",
      razonAnulacion: "Solicitud del cliente",
    });
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/TransaccionCompra/visa-direct/tx_visa_1/anular",
      expect.objectContaining({
        body: { numeroTarjeta: "4111111111111111", razonAnulacion: "Solicitud del cliente" },
      })
    );

    // Validations
    await expect(tx.get("")).rejects.toThrow(WompiError);
    await expect(
      tx.create({
        monto: -5,
        emailCliente: "not-an-email",
        nombreCliente: "",
      })
    ).rejects.toThrow(WompiError);
    // POST /TransaccionCompra does not accept American Express...
    await expect(
      tx.create({
        tarjetaCreditoDebido: {
          numeroTarjeta: "378282246310005",
          cvv: "123",
          mesVencimiento: 12,
          anioVencimiento: 2028,
        },
        monto: 25.5,
        emailCliente: "cliente@ejemplo.com",
        nombreCliente: "Ana Pérez",
      })
    ).rejects.toThrow(/must not start with 3/);
    // ...nor a CVV longer than 3 digits.
    await expect(
      tx.create({
        tarjetaCreditoDebido: {
          numeroTarjeta: "4111111111111111",
          cvv: "1234",
          mesVencimiento: 12,
          anioVencimiento: 2028,
        },
        monto: 25.5,
        emailCliente: "cliente@ejemplo.com",
        nombreCliente: "Ana Pérez",
      })
    ).rejects.toThrow(/exactly 3 digits/);
    await expect(
      tx.create3DS({
        monto: 25.5,
        urlRedirect: "",
        nombre: "Ana",
        apellido: "Pérez",
        email: "cliente@ejemplo.com",
        ciudad: "San Salvador",
        direccion: "Calle 1, casa 2",
        idPais: "SV",
        idRegion: "SV-SS",
        codigoPostal: "1101",
        telefono: "70000000",
      })
    ).rejects.toThrow(WompiError);
    // 3DS rejects a request with both card options and one with none.
    await expect(
      tx.create3DS({
        tarjetaCreditoDebido: {
          numeroTarjeta: "4111111111111111",
          cvv: "123",
          mesVencimiento: 12,
          anioVencimiento: 2028,
        },
        datosTarjetaTokenizada: { token: "tok_123", cvv: "123" },
        monto: 25.5,
        urlRedirect: "https://example.com/3ds",
        nombre: "Ana",
        apellido: "Pérez",
        email: "cliente@ejemplo.com",
        ciudad: "San Salvador",
        direccion: "Calle 1, casa 2",
        idPais: "SV",
        idRegion: "SV-SS",
        codigoPostal: "1101",
        telefono: "70000000",
      })
    ).rejects.toThrow(WompiError);
    await expect(
      tx.create3DS({
        monto: 25.5,
        urlRedirect: "https://example.com/3ds",
        nombre: "Ana",
        apellido: "Pérez",
        email: "cliente@ejemplo.com",
        ciudad: "San Salvador",
        direccion: "Calle 1, casa 2",
        idPais: "SV",
        idRegion: "SV-SS",
        codigoPostal: "1101",
        telefono: "70000000",
      })
    ).rejects.toThrow(WompiError);
    await expect(
      tx.createTokenized({
        monto: 25.5,
        emailCliente: "cliente@ejemplo.com",
        nombreCliente: "Ana Pérez",
        tokenTarjeta: "",
        cvv: "123",
      })
    ).rejects.toThrow(WompiError);
    // cvv is required: the API rejects tokenized charges without it
    await expect(
      tx.createTokenized({
        monto: 25.5,
        emailCliente: "cliente@ejemplo.com",
        nombreCliente: "Ana Pérez",
        tokenTarjeta: "tok_123",
      } as unknown as Parameters<typeof tx.createTokenized>[0])
    ).rejects.toThrow(WompiError);
    await expect(tx.cancelVisaDirect("", { numeroTarjeta: "4111111111111111" })).rejects.toThrow(
      WompiError
    );
    await expect(tx.cancelVisaDirect("tx_visa_1", { numeroTarjeta: "123" })).rejects.toThrow(
      WompiError
    );
  });

  it("exercises RecurringResource methods and validations", async () => {
    const http = createMockHttp();
    const recurring = new RecurringResource(http);

    await recurring.create({
      nombre: "Plan Mensual",
      monto: 29.99,
      diaDePago: 15,
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/EnlacePagoRecurrente",
      expect.objectContaining({
        body: expect.objectContaining({ nombre: "Plan Mensual", monto: 29.99, diaDePago: 15 }),
      })
    );

    await recurring.list({ page: 1 });
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/EnlacePagoRecurrente",
      expect.objectContaining({ query: { PaginaActual: 1 } })
    );

    await recurring.get("enl_rec_123");
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/EnlacePagoRecurrente/enl_rec_123",
      expect.anything()
    );

    await recurring.update("enl_rec_123", { nombre: "Plan Actualizado", monto: 34.99 });
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/EnlacePagoRecurrente/enl_rec_123",
      expect.objectContaining({
        body: expect.objectContaining({ nombre: "Plan Actualizado", monto: 34.99 }),
      })
    );

    await recurring.deactivate("enl_rec_123");
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/EnlacePagoRecurrente/enl_rec_123",
      expect.anything()
    );

    await recurring.subscribers("enl_rec_123");
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/EnlacePagoRecurrente/enl_rec_123/suscripciones",
      expect.anything()
    );

    // Image endpoints declared by the spec for recurring links.
    await recurring.addImage("enl_rec_123", new Blob(["image-bytes"], { type: "image/png" }));
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/EnlacePagoRecurrente/enl_rec_123/imagen",
      expect.objectContaining({ body: expect.any(FormData) })
    );

    await recurring.removeImage("enl_rec_123");
    expect(http.request).toHaveBeenCalledWith(
      "DELETE",
      "/EnlacePagoRecurrente/enl_rec_123/imagen",
      expect.anything()
    );

    // Validations
    await expect(
      recurring.create({
        nombre: "",
        monto: -10,
        diaDePago: 40,
      })
    ).rejects.toThrow(WompiError);
    // A residual `precio` (the legacy cents field) must fail loudly instead of
    // being stripped by zod and silently ignored by Wompi.
    await expect(
      recurring.create({
        nombre: "Plan Mensual",
        monto: 29.99,
        diaDePago: 15,
        precio: 2999,
      } as unknown as Parameters<typeof recurring.create>[0])
    ).rejects.toThrow(WompiError);
    await expect(recurring.update("enl_rec_123", { nombre: "Plan", monto: -1 })).rejects.toThrow(
      WompiError
    );
    await expect(recurring.get("")).rejects.toThrow(WompiError);
    await expect(recurring.update("", { nombre: "Plan", monto: 10 })).rejects.toThrow(WompiError);
    await expect(recurring.deactivate("")).rejects.toThrow(WompiError);
    await expect(recurring.subscribers("")).rejects.toThrow(WompiError);
    await expect(recurring.addImage("", new Uint8Array([1]))).rejects.toThrow(WompiError);
    await expect(recurring.addImage("enl_rec_123", new Uint8Array())).rejects.toThrow(WompiError);
    await expect(recurring.removeImage("")).rejects.toThrow(WompiError);
  });

  it("exercises TokenizationResource methods and validations", async () => {
    const http = createMockHttp();
    const tokens = new TokenizationResource(http);

    await tokens.create({
      numeroTarjeta: "4111111111111111",
      cvv: "123",
      mesVencimiento: 12,
      anioVencimiento: 2028,
    });
    expect(http.request).toHaveBeenCalledWith("POST", "/Tokenizacion", expect.anything());

    await tokens.list();
    expect(http.request).toHaveBeenCalledWith("GET", "/Tokenizacion", expect.anything());

    await tokens.list({ page: 2, pageSize: 50 });
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/Tokenizacion",
      expect.objectContaining({ query: { PaginaActual: 2, CantidadPorPagina: 50 } })
    );

    await tokens.delete("tok_123");
    expect(http.request).toHaveBeenCalledWith("DELETE", "/Tokenizacion/tok_123", expect.anything());

    await expect(
      tokens.create({
        numeroTarjeta: "123",
        cvv: "1",
        mesVencimiento: 14,
        anioVencimiento: 2020,
      })
    ).rejects.toThrow(WompiError);
    await expect(tokens.delete("")).rejects.toThrow(WompiError);
  });

  it("exercises BitcoinResource methods and validations", async () => {
    const http = createMockHttp();
    const bitcoin = new BitcoinResource(http);

    await bitcoin.create({
      idAplicativo: "app_1",
      monto: 50,
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/Bitcoin",
      expect.anything()
    );

    await expect(
      bitcoin.create({
        idAplicativo: "",
        monto: -5,
      })
    ).rejects.toThrow(WompiError);
  });

  it("exercises QrResource methods and validations", async () => {
    const http = createMockHttp();
    const qr = new QrResource(http);

    await qr.create({
      urlEnlacePago: "https://wompi.sv/link/qr-123",
      datosAdicionales: { ordenId: "ORD-1" },
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/PagoQr",
      expect.objectContaining({
        body: {
          urlEnlacePago: "https://wompi.sv/link/qr-123",
          datosAdicionales: { ordenId: "ORD-1" },
        },
      })
    );

    await qr.finalize("tx_qr_123", {
      resultadoTransaccion: 1,
      fechaTransaccion: "2026-09-27T12:00:00.000Z",
      codigoAutorizacion: "AUTH123",
    });
    expect(http.request).toHaveBeenCalledWith(
      "PUT",
      "/TransaccionCompra/PagoQr/tx_qr_123",
      expect.objectContaining({
        body: {
          resultadoTransaccion: 1,
          fechaTransaccion: "2026-09-27T12:00:00.000Z",
          codigoAutorizacion: "AUTH123",
        },
      })
    );

    await expect(
      qr.create({
        urlEnlacePago: "not-a-url",
      })
    ).rejects.toThrow(WompiError);
    await expect(
      qr.finalize("", { resultadoTransaccion: 1, fechaTransaccion: "x" })
    ).rejects.toThrow(WompiError);
    await expect(
      qr.finalize("tx_qr_123", {
        resultadoTransaccion: 99 as unknown as 0,
        fechaTransaccion: "not-a-date",
      })
    ).rejects.toThrow(WompiError);
  });

  it("exercises QuickPayResource methods and validations", async () => {
    const http = createMockHttp();
    const quickPay = new QuickPayResource(http);

    await quickPay.create({
      monto: 2000,
      idExterno: "ORD-77",
      configuracion: { urlWebhook: "https://example.com/wompi/webhook" },
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/Quick-pay",
      expect.objectContaining({
        body: {
          monto: 2000,
          idExterno: "ORD-77",
          configuracion: { urlWebhook: "https://example.com/wompi/webhook" },
        },
      })
    );

    await expect(
      quickPay.create({
        monto: -10,
      })
    ).rejects.toThrow(WompiError);
  });

  it("exercises BusinessResource methods and validations", async () => {
    const http = createMockHttp();
    const business = new BusinessResource(http);

    await business.get();
    expect(http.request).toHaveBeenCalledWith("GET", "/Aplicativo", expect.anything());

    await business.getById("neg_123");
    expect(http.request).toHaveBeenCalledWith("GET", "/Aplicativo/neg_123", expect.anything());

    await business.activateMpos("neg_123");
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/Cuenta/neg_123/activar-mpos",
      expect.anything()
    );

    await expect(business.getById("")).rejects.toThrow(WompiError);
    await expect(business.activateMpos("")).rejects.toThrow(WompiError);
  });

  it("exercises TapOnPhoneResource methods and validations", async () => {
    const http = createMockHttp();
    const tap = new TapOnPhoneResource(http);

    await tap.register("neg_1", { deviceId: "dev_123" });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/Cuenta/neg_1/TapOnPhone",
      expect.objectContaining({ body: { deviceId: "dev_123" } })
    );

    await tap.unregister("neg_1");
    expect(http.request).toHaveBeenCalledWith(
      "DELETE",
      "/Cuenta/neg_1/TapOnPhone",
      expect.not.objectContaining({ body: expect.anything() })
    );

    await expect(tap.register("", { deviceId: "dev_123" })).rejects.toThrow(WompiError);
    await expect(tap.register("neg_1", { deviceId: "" })).rejects.toThrow(WompiError);
    await expect(tap.unregister("")).rejects.toThrow(WompiError);
  });

  it("exercises MposResource methods and validations", async () => {
    const http = createMockHttp();
    const mpos = new MposResource(http);

    await mpos.list();
    expect(http.request).toHaveBeenCalledWith("GET", "/Mpos", expect.anything());

    await mpos.createTransaction({
      posId: "pos_123",
      tlv: "mock_tlv_data",
      tipoTransaccion: 4,
    });
    expect(http.request).toHaveBeenCalledWith("POST", "/TransaccionCompra/Mpos", expect.anything());

    await mpos.createBanda({
      posId: "pos_123",
      numeroTarjeta: "4111111111111111",
      mesVencimiento: 12,
      anioVencimiento: 2028,
      monto: 1000,
      tarjetaBan: "mock_track2_data",
      llaveTarjetaBan: "mock_ksn_data",
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/Mpos/Banda",
      expect.anything()
    );

    await mpos.sendReceipt({ idTransaccion: "tx_123", email: "cliente@demo.sv" });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/Mpos/tx_123/enviar-comprobante",
      expect.objectContaining({ body: { email: "cliente@demo.sv" } })
    );

    await mpos.addSignature({
      idTransaccion: "tx_123",
      file: new Blob(["signature-bytes"], { type: "image/png" }),
    });
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/TransaccionCompra/Mpos/tx_123/firma",
      expect.objectContaining({ body: expect.any(FormData) })
    );

    await mpos.request({
      nombre: "Comercio Demo",
      email: "comercio@demo.sv",
      celular: "7777-7777",
      direccionEntrega: "San Salvador",
      idDepartamento: 1,
      idMunicipio: 2,
    });
    expect(http.request).toHaveBeenCalledWith("POST", "/Mpos/Solicitar", expect.anything());

    await mpos.register([{ mposId: "pos_123", friendlyName: "Caja 1" }]);
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/Mpos/Registrar",
      expect.objectContaining({ body: [{ mposId: "pos_123", friendlyName: "Caja 1" }] })
    );

    await mpos.activate("pos_123");
    expect(http.request).toHaveBeenCalledWith("POST", "/Mpos/pos_123/activar", expect.anything());

    await mpos.deactivate("pos_123");
    expect(http.request).toHaveBeenCalledWith(
      "POST",
      "/Mpos/pos_123/desactivar",
      expect.anything()
    );

    // Validations
    await expect(
      mpos.createTransaction({
        posId: "",
        tlv: "",
        tipoTransaccion: 4,
      })
    ).rejects.toThrow(WompiError);
    // `tipoTransaccion` is required and only 4 (MPosChip) / 5 (MPosContactless)
    // are accepted; the `0` of Wompi's JSON examples is a schema placeholder.
    await expect(
      mpos.createTransaction({
        posId: "pos_123",
        tlv: "mock_tlv_data",
        tipoTransaccion: 0 as unknown as 4,
      })
    ).rejects.toThrow(/must be 4 \(MPosChip\) or 5 \(MPosContactless\)/);
    await expect(
      mpos.createTransaction({
        posId: "pos_123",
        tlv: "mock_tlv_data",
      } as unknown as Parameters<typeof mpos.createTransaction>[0])
    ).rejects.toThrow(WompiError);
    await expect(
      mpos.createBanda({
        posId: "",
        numeroTarjeta: "123",
        mesVencimiento: 14,
        anioVencimiento: 2020,
        monto: -1,
        tarjetaBan: "",
        llaveTarjetaBan: "",
      })
    ).rejects.toThrow(WompiError);
    await expect(mpos.sendReceipt({ idTransaccion: "", email: "not-an-email" })).rejects.toThrow(
      WompiError
    );
    await expect(mpos.addSignature({ idTransaccion: "", file: new Blob(["x"]) })).rejects.toThrow(
      WompiError
    );
    await expect(
      mpos.request({
        nombre: "",
        email: "not-an-email",
        celular: "",
        direccionEntrega: "",
        idDepartamento: -1,
        idMunicipio: -1,
      })
    ).rejects.toThrow(WompiError);
    await expect(mpos.register([])).rejects.toThrow(WompiError);
    await expect(mpos.register([{ mposId: "", friendlyName: "" }])).rejects.toThrow(WompiError);
    await expect(mpos.activate("")).rejects.toThrow(WompiError);
    await expect(mpos.deactivate("")).rejects.toThrow(WompiError);
  });

  it("exercises ReceiptsResource, StatisticsResource and IsoRegionsResource", async () => {
    const http = createMockHttp();
    const receipts = new ReceiptsResource(http);
    const stats = new StatisticsResource(http);
    const regions = new IsoRegionsResource(http);

    await receipts.get("rc_123");
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/TransaccionCompra/rc_123/comprobante",
      expect.anything()
    );
    await expect(receipts.get("")).rejects.toThrow(WompiError);

    await stats.daily();
    expect(http.request).toHaveBeenCalledWith(
      "GET",
      "/TransaccionCompra/estadistica/diaria",
      expect.anything()
    );

    await regions.list();
    expect(http.request).toHaveBeenCalledWith("GET", "/api/Regiones", expect.anything());
  });

  it("exercises WompiError factories and helpers", () => {
    const authErr = WompiError.authFailed("Token bad");
    expect(authErr.code).toBe(WompiErrorCode.AUTH_FAILED);
    expect(authErr.statusCode).toBe(401);

    const netErr = WompiError.network("DNS timeout");
    expect(netErr.code).toBe(WompiErrorCode.NETWORK_ERROR);

    const rateErr = WompiError.rateLimited();
    expect(rateErr.code).toBe(WompiErrorCode.RATE_LIMITED);
    expect(rateErr.statusCode).toBe(429);

    const from401 = WompiError.fromHttpResponse(401, "No auth");
    expect(from401.code).toBe(WompiErrorCode.AUTH_FAILED);

    const from429 = WompiError.fromHttpResponse(429, "Slow down");
    expect(from429.code).toBe(WompiErrorCode.RATE_LIMITED);

    const from500 = WompiError.fromHttpResponse(500, { error: "Internal" });
    expect(from500.code).toBe(WompiErrorCode.SERVER_ERROR);

    const from400 = WompiError.fromHttpResponse(400, "Bad Request");
    expect(from400.code).toBe(WompiErrorCode.BAD_REQUEST);
  });
});
