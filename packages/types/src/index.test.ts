import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type Create3DSTransactionInput,
  type CreateTransactionInput,
  type CreateVisaDirectTransactionInput,
  type PagedResult,
  type ParsedWebhookEvent,
  type WompiAuthConfig,
  WompiErrorCode,
  type WompiRegion,
  type WompiWebhookPayload,
} from "./index.js";

/**
 * These tests guard the public contract of `@wompikit/types`:
 *
 * - the runtime surface (`WompiErrorCode`) is asserted against the canonical
 *   list documented in the docs `api-reference/core.md` page;
 * - the type surface is asserted with `expectTypeOf`, which fails `tsc --noEmit`
 *   (i.e. `pnpm typecheck`) when a published type drifts.
 */
describe("@wompikit/types", () => {
  describe("WompiErrorCode (only runtime export)", () => {
    const entries = Object.entries(WompiErrorCode);

    it("exposes exactly the canonical set of error codes", () => {
      expect(entries).toHaveLength(11);
      expect(Object.keys(WompiErrorCode).sort()).toEqual([
        "AUTH_FAILED",
        "BAD_REQUEST",
        "CONFIG_INVALID",
        "IDEMPOTENCY_CONFLICT",
        "NETWORK_ERROR",
        "NOT_SUPPORTED",
        "RATE_LIMITED",
        "SERVER_ERROR",
        "UNKNOWN",
        "VALIDATION_ERROR",
        "WEBHOOK_INVALID",
      ]);
    });

    it("keeps every code unique and namespaced after its key", () => {
      const values = entries.map(([, value]) => value);
      expect(new Set(values).size).toBe(values.length);
      for (const [key, value] of entries) {
        expect(value).toBe(`WOMPIKIT_${key}`);
      }
    });
  });

  describe("public type contracts", () => {
    it("pins the supported regions and the auth config shape", () => {
      expectTypeOf<WompiRegion>().toEqualTypeOf<"sv" | "gt" | "pa">();
      expectTypeOf<WompiAuthConfig["clientId"]>().toEqualTypeOf<string>();
      expectTypeOf<WompiAuthConfig["clientSecret"]>().toEqualTypeOf<string>();
      expectTypeOf<WompiAuthConfig["region"]>().toEqualTypeOf<WompiRegion | undefined>();
    });

    it("pins the pagination wrapper returned by list helpers", () => {
      expectTypeOf<PagedResult<string>["resultado"]>().toEqualTypeOf<string[] | null>();
      expectTypeOf<PagedResult<string>["totalPaginas"]>().toEqualTypeOf<number>();
    });

    it("exposes idExterno on every create-transaction input", () => {
      // Documented in guides/limitations.md: reconciliation relies on idExterno
      // being available beyond `quickPay.create()`.
      expectTypeOf<CreateTransactionInput["idExterno"]>().toEqualTypeOf<
        string | null | undefined
      >();
      expectTypeOf<Create3DSTransactionInput["idExterno"]>().toEqualTypeOf<
        string | null | undefined
      >();
      expectTypeOf<CreateVisaDirectTransactionInput["idExterno"]>().toEqualTypeOf<
        string | null | undefined
      >();
    });

    it("pins the webhook payload and the discriminated event union", () => {
      expectTypeOf<WompiWebhookPayload["IdTransaccion"]>().toEqualTypeOf<string>();
      expectTypeOf<WompiWebhookPayload["Monto"]>().toEqualTypeOf<number>();
      expectTypeOf<ParsedWebhookEvent["type"]>().toEqualTypeOf<
        | "transaction.approved"
        | "transaction.declined"
        | "transaction.failed"
        | "transaction.pending"
        | "payment_link.created"
        | "payment_link.activated"
        | "payment_link.deactivated"
        | "recurring.subscription_created"
        | "recurring.subscription_charged"
        | "recurring.subscription_failed"
        | "recurring.subscription_cancelled"
      >();
      expectTypeOf<
        Extract<ParsedWebhookEvent, { type: "transaction.approved" }>["data"]
      >().toEqualTypeOf<WompiWebhookPayload>();
    });
  });
});
