import { createHmac } from "node:crypto";
import type { WompiWebhookPayload } from "@wompikit/types";
import { describe, expect, it, vi } from "vitest";
import { WebhookError } from "./errors.js";
import { createWebhookHandler } from "./handler.js";
import { parseWebhook } from "./parse.js";
import {
  assertRedirectHash,
  computeRedirectHash,
  detectRedirectVariant,
  extractRedirectParams,
  verifyRedirectHash,
} from "./redirect.js";
import { generateWebhookSignature, verifyWebhookSignature, WebhookValidator } from "./verify.js";

/**
 * Independent HMAC implementation used to build the redirect URLs of the tests:
 * the point is to check the SDK against Wompi's documented concatenation order,
 * not to feed it its own output.
 */
function wompiRedirectHash(values: string[], secret: string): string {
  return createHmac("sha256", secret).update(values.join(""), "utf8").digest("hex");
}

describe("@wompikit/webhooks Suite", () => {
  const secret = "super_secret_webhook_key_12345";

  const samplePayload: WompiWebhookPayload = {
    IdCuenta: "acc_100",
    FechaTransaccion: new Date().toISOString(),
    Monto: 4500,
    ModuloUtilizado: "EnlacePago",
    FormaPagoUtilizada: "PagoNormal",
    IdTransaccion: "txn_9999",
    ResultadoTransaccion: "ExitosaAprobada",
    CodigoAutorizacion: "AUTH777",
    IdIntentoPago: "int_1",
    Cantidad: 1,
    EsProductiva: false,
    Aplicativo: { Id: "app_1", Nombre: "Tienda Demo", Url: "https://demo.example.com" },
    EnlacePago: null,
    cliente: { Nombre: "Juan Perez", Email: "usuario@example.com" },
  };

  const payloadString = JSON.stringify(samplePayload);

  it("successfully verifies a valid HMAC signature", () => {
    const signature = generateWebhookSignature(payloadString, secret);
    const verified = verifyWebhookSignature({
      payload: payloadString,
      signature,
      secret,
    });

    expect(verified.IdTransaccion).toBe("txn_9999");
    expect(verified.Monto).toBe(4500);
  });

  it("rejects an invalid or tampered signature", () => {
    const signature = generateWebhookSignature(payloadString, secret);
    const tamperedPayload = payloadString.replace("4500", "9999");

    expect(() =>
      verifyWebhookSignature({
        payload: tamperedPayload,
        signature,
        secret,
      })
    ).toThrow(WebhookError);

    try {
      verifyWebhookSignature({
        payload: tamperedPayload,
        signature,
        secret,
      });
    } catch (err: unknown) {
      expect((err as WebhookError).code).toBe("WEBHOOK_INVALID_SIGNATURE");
    }
  });

  it("accepts an uppercase hex signature (hex casing is not significant)", () => {
    const signature = generateWebhookSignature(payloadString, secret).toUpperCase();
    const verified = verifyWebhookSignature({
      payload: payloadString,
      signature,
      secret,
    });

    expect(verified.IdTransaccion).toBe("txn_9999");
  });

  it("rejects a webhook if signature buffer length does not match", () => {
    expect(() =>
      verifyWebhookSignature({
        payload: payloadString,
        signature: "short_invalid_sig",
        secret,
      })
    ).toThrow(WebhookError);
  });

  it("rejects malformed JSON payloads", () => {
    const brokenJson = "{ invalid_json: ";
    const signature = generateWebhookSignature(brokenJson, secret);

    expect(() =>
      verifyWebhookSignature({
        payload: brokenJson,
        signature,
        secret,
      })
    ).toThrow(WebhookError);
  });

  it.each(["null", "[]", "123", '"text"', "true"])(
    "rejects a correctly signed non-object JSON payload: %s",
    (payload) => {
      const signature = generateWebhookSignature(payload, secret);

      try {
        verifyWebhookSignature({ payload, signature, secret });
        throw new Error("verifyWebhookSignature should have thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(WebhookError);
        expect((err as WebhookError).code).toBe("WEBHOOK_MALFORMED");
      }
    }
  );

  it("reports a signed null payload as WebhookError to webhook handler onError callbacks", async () => {
    const onError = vi.fn();
    const handler = createWebhookHandler({ secret, onError });
    const signature = generateWebhookSignature("null", secret);

    await expect(handler.handle("null", signature)).rejects.toBeInstanceOf(WebhookError);
    expect(onError).toHaveBeenCalledWith(expect.any(WebhookError));
  });

  it("enforces replay attack protection with tolerance window", () => {
    // 10 minutes ago
    const expiredDate = new Date(Date.now() - 600 * 1000).toISOString();
    const expiredPayload = JSON.stringify({
      ...samplePayload,
      FechaTransaccion: expiredDate,
    });
    const signature = generateWebhookSignature(expiredPayload, secret);

    expect(() =>
      verifyWebhookSignature({
        payload: expiredPayload,
        signature,
        secret,
        tolerance: 300, // 5 minutes tolerance
      })
    ).toThrow(WebhookError);

    try {
      verifyWebhookSignature({
        payload: expiredPayload,
        signature,
        secret,
        tolerance: 300,
      });
    } catch (err) {
      expect((err as WebhookError).code).toBe("WEBHOOK_EXPIRED");
    }
  });

  it("correctly parses events into discriminated unions", () => {
    const approvedEvent = parseWebhook(samplePayload);
    expect(approvedEvent.type).toBe("transaction.approved");
    if (approvedEvent.type === "transaction.approved") {
      expect(approvedEvent.data.IdTransaccion).toBe("txn_9999");
    }

    const declinedPayload: WompiWebhookPayload = {
      ...samplePayload,
      ResultadoTransaccion: "ExitosaDeclinada",
    };
    const declinedEvent = parseWebhook(declinedPayload);
    expect(declinedEvent.type).toBe("transaction.declined");

    const recurringPayload: WompiWebhookPayload = {
      ...samplePayload,
      ModuloUtilizado: "EnlacePagoRecurrente",
      ResultadoTransaccion: "ExitosaAprobada",
    };
    const recurringEvent = parseWebhook(recurringPayload);
    expect(recurringEvent.type).toBe("recurring.subscription_charged");
  });

  it('maps "Fallida" and unknown results to transaction.failed, not pending', () => {
    const failedEvent = parseWebhook({
      ...samplePayload,
      ResultadoTransaccion: "Fallida",
    });
    expect(failedEvent.type).toBe("transaction.failed");
    if (failedEvent.type === "transaction.failed") {
      expect(failedEvent.data.ResultadoTransaccion).toBe("Fallida");
    }

    // Any non-standard result is a terminal failure as well.
    const unknownEvent = parseWebhook({
      ...samplePayload,
      ResultadoTransaccion: "RechazadaPorBanco",
    });
    expect(unknownEvent.type).toBe("transaction.failed");

    // A genuinely pending transaction keeps its own event type.
    const pendingEvent = parseWebhook({
      ...samplePayload,
      ResultadoTransaccion: "Pendiente",
    });
    expect(pendingEvent.type).toBe("transaction.pending");
  });

  it("never fabricates FechaTransaccion: missing or invalid timestamps are malformed payloads", () => {
    const { FechaTransaccion: _omitted, ...withoutTimestamp } = samplePayload;

    expect(() => parseWebhook(withoutTimestamp as WompiWebhookPayload)).toThrow(WebhookError);

    try {
      parseWebhook(withoutTimestamp as WompiWebhookPayload);
    } catch (err) {
      expect((err as WebhookError).code).toBe("WEBHOOK_MALFORMED");
    }

    expect(() => parseWebhook({ ...samplePayload, FechaTransaccion: "no-es-una-fecha" })).toThrow(
      WebhookError
    );

    // Valid payloads keep their own timestamp (never "now").
    const event = parseWebhook(samplePayload);
    expect(event.timestamp).toBe(samplePayload.FechaTransaccion);
  });

  it("WebhookValidator.parseEvent refuses to parse unverified payloads", () => {
    const validator = new WebhookValidator({ secret });
    const signature = generateWebhookSignature(payloadString, secret);

    // No verification at all.
    expect(() => validator.parseEvent(payloadString)).toThrow(WebhookError);

    // A failed verification does not unlock parsing.
    expect(validator.verify(payloadString, "wrong_signature")).toBe(false);
    expect(() => validator.parseEvent(payloadString)).toThrow(WebhookError);

    // Verifying a different payload does not unlock this one either.
    validator.verify(payloadString, signature);
    const otherPayload = JSON.stringify({ ...samplePayload, IdTransaccion: "txn_other" });
    expect(() => validator.parseEvent(otherPayload)).toThrow(WebhookError);

    // verify() + parseEvent() on the same payload works.
    expect(validator.parseEvent(payloadString).IdTransaccion).toBe("txn_9999");

    // Passing the signature directly verifies and parses in one step.
    const otherSignature = generateWebhookSignature(otherPayload, secret);
    expect(validator.parseEvent(otherPayload, otherSignature).IdTransaccion).toBe("txn_other");
    expect(() => validator.parseEvent(otherPayload, "deadbeef")).toThrow(WebhookError);
  });

  it("dispatches events via createWebhookHandler", async () => {
    const handler = createWebhookHandler({ secret });
    const mockApprovedHandler = vi.fn();
    const mockDeclinedHandler = vi.fn();

    handler.on("transaction.approved", mockApprovedHandler);
    handler.on("transaction.declined", mockDeclinedHandler);

    const signature = generateWebhookSignature(payloadString, secret);
    await handler.handle(payloadString, signature);

    expect(mockApprovedHandler).toHaveBeenCalledTimes(1);
    expect(mockDeclinedHandler).not.toHaveBeenCalled();
  });
});

describe("Wompi redirect URL hash validation", () => {
  const redirectSecret = "api_secret_test";

  // Documented order for POST /TransaccionCompra redirects.
  const apiValues = ["tx_1", "25.50", "false", "PagoNormal", "true", "AUTH-1", "OK"];
  const apiQuery =
    "idTransaccion=tx_1&monto=25.50&esReal=false&formaPago=PagoNormal&esAprobada=true&codigoAutorizacion=AUTH-1&mensaje=OK";

  it("validates an API redirect built in Wompi's documented order", () => {
    const hash = wompiRedirectHash(apiValues, redirectSecret);
    const result = verifyRedirectHash({
      url: `https://tienda.example.com/gracias?${apiQuery}&hash=${hash}`,
      secret: redirectSecret,
    });

    expect(result.valid).toBe(true);
    expect(result.variant).toBe("api");
    expect(result.signedPayload).toBe(apiValues.join(""));
    expect(result.params.idTransaccion).toBe("tx_1");
    expect(result.params.esAprobada).toBe("true");
  });

  it("validates a payment-link redirect with its own (shorter) order", () => {
    // identificadorEnlaceComercio, idTransaccion, idEnlace, monto
    const values = ["ORD-1", "tx_2", "77", "10.00"];
    const hash = wompiRedirectHash(values, redirectSecret);
    const url = `https://tienda.example.com/gracias?identificadorEnlaceComercio=ORD-1&idTransaccion=tx_2&idEnlace=77&monto=10.00&hash=${hash}`;

    const result = verifyRedirectHash({ url, secret: redirectSecret });
    expect(result.valid).toBe(true);
    expect(result.variant).toBe("payment_link");
    expect(result.signedPayload).toBe("ORD-1tx_27710.00");
  });

  it("detects the variant from the parameters, and honours an explicit override", () => {
    const params = extractRedirectParams(
      `https://tienda.example.com/gracias?${apiQuery}&hash=deadbeef`
    );
    expect(detectRedirectVariant(params)).toBe("api");

    const linkParams = extractRedirectParams(
      "https://tienda.example.com/gracias?identificadorEnlaceComercio=ORD-1&idTransaccion=tx_2&hash=deadbeef"
    );
    expect(detectRedirectVariant(linkParams)).toBe("payment_link");

    // Forcing the wrong variant produces a different (invalid) signature.
    const hash = wompiRedirectHash(apiValues, redirectSecret);
    const forced = verifyRedirectHash({
      url: `https://tienda.example.com/gracias?${apiQuery}&hash=${hash}`,
      secret: redirectSecret,
      variant: "payment_link",
    });
    expect(forced.valid).toBe(false);
    expect(forced.reason).toContain("mismatch");
  });

  it("rejects tampered parameters and a wrong secret", () => {
    const hash = wompiRedirectHash(apiValues, redirectSecret);

    const tampered = verifyRedirectHash({
      url: `https://tienda.example.com/gracias?${apiQuery.replace("monto=25.50", "monto=999.99")}&hash=${hash}`,
      secret: redirectSecret,
    });
    expect(tampered.valid).toBe(false);
    expect(tampered.receivedHash).toBe(hash);

    const wrongSecret = verifyRedirectHash({
      url: `https://tienda.example.com/gracias?${apiQuery}&hash=${hash}`,
      secret: "otro_secreto",
    });
    expect(wrongSecret.valid).toBe(false);
  });

  it("compares the hash case-insensitively", () => {
    const hash = wompiRedirectHash(apiValues, redirectSecret);
    const result = verifyRedirectHash({
      url: `https://tienda.example.com/gracias?${apiQuery}&hash=${hash.toUpperCase()}`,
      secret: redirectSecret,
    });

    expect(result.valid).toBe(true);
    expect(result.receivedHash).toBe(hash);
  });

  it("reports a missing hash instead of silently passing", () => {
    const result = verifyRedirectHash({
      url: `https://tienda.example.com/gracias?${apiQuery}`,
      secret: redirectSecret,
    });

    expect(result.valid).toBe(false);
    expect(result.receivedHash).toBeNull();
    expect(result.reason).toContain("no `hash` parameter");
  });

  it("assertRedirectHash throws REDIRECT_INVALID_HASH and returns the params when valid", () => {
    const hash = wompiRedirectHash(apiValues, redirectSecret);
    const url = `https://tienda.example.com/gracias?${apiQuery}&hash=${hash}`;

    expect(assertRedirectHash({ url, secret: redirectSecret }).idTransaccion).toBe("tx_1");

    try {
      assertRedirectHash({
        url: url.replace(hash, "0".repeat(hash.length)),
        secret: redirectSecret,
      });
      throw new Error("assertRedirectHash should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(WebhookError);
      expect((err as WebhookError).code).toBe("REDIRECT_INVALID_HASH");
    }
  });

  it("throws REDIRECT_MALFORMED when there is neither url nor params, or no secret", () => {
    try {
      verifyRedirectHash({ secret: redirectSecret });
      throw new Error("verifyRedirectHash should have thrown");
    } catch (err) {
      expect((err as WebhookError).code).toBe("REDIRECT_MALFORMED");
    }

    const params = extractRedirectParams(`https://tienda.example.com/gracias?${apiQuery}&hash=x`);
    expect(() => computeRedirectHash(params, "")).toThrow(WebhookError);
  });

  it("skips absent parameters when building the signed payload", () => {
    // A 3DS redirect may omit `codigoAutorizacion`; Wompi concatenates only the
    // parameters it actually sent.
    const values = ["tx_3", "5.00", "false", "PagoNormal", "true", "OK"];
    const hash = wompiRedirectHash(values, redirectSecret);
    const url = `https://tienda.example.com/gracias?idTransaccion=tx_3&monto=5.00&esReal=false&formaPago=PagoNormal&esAprobada=true&mensaje=OK&hash=${hash}`;

    const result = verifyRedirectHash({ url, secret: redirectSecret });
    expect(result.valid).toBe(true);
    expect(result.signedPayload).toBe("tx_35.00falsePagoNormaltrueOK");
  });
});
