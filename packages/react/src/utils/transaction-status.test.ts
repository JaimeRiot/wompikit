import { describe, expect, it } from "vitest";
import {
  normalizeResultadoTransaccion,
  resultadoTransaccionFromCode,
} from "./transaction-status.js";

describe("transaction-status", () => {
  it("maps the numeric codes declared by the OpenAPI spec", () => {
    expect(resultadoTransaccionFromCode(0)).toBe("ExitosaAprobada");
    expect(resultadoTransaccionFromCode(1)).toBe("ExitosaDeclinada");
    expect(resultadoTransaccionFromCode(2)).toBe("Fallida");
  });

  it("normalizes the strings the live API actually returns", () => {
    // GET /TransaccionCompra/{id} returns "ExitosaAprobada" / "PagoNormal" even
    // though the spec declares integer enums.
    expect(normalizeResultadoTransaccion("ExitosaAprobada")).toBe("ExitosaAprobada");
    expect(normalizeResultadoTransaccion("ExitosaDeclinada")).toBe("ExitosaDeclinada");
    expect(normalizeResultadoTransaccion("Fallida")).toBe("Fallida");
    expect(normalizeResultadoTransaccion("Pendiente")).toBe("Pendiente");
  });

  it("still normalizes numeric codes", () => {
    expect(normalizeResultadoTransaccion(0)).toBe("ExitosaAprobada");
    expect(normalizeResultadoTransaccion(2)).toBe("Fallida");
  });
});
