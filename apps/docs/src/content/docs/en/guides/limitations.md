---

title: Wompi SV API Limitations
description: Capabilities the Wompi El Salvador API does not expose and how to work around each one.
---

This page documents what the Wompi El Salvador API does **not** offer today. Everything here was verified against the public [OpenAPI spec](https://api.wompi.sv/swagger/v1/swagger.json) and the [official documentation](https://docs.wompi.sv). Knowing these limits prevents you from designing features the gateway cannot fulfill.

:::caution
Several of these limitations have no API-level solution: they require manual steps in the [Wompi panel](https://panel.wompi.sv) or enablement by Wompi support.
:::

## Summary

| #   | Limitation                                                 | Workaround                                                         |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| 1   | No refund or card void API                                 | Manual refund from the panel; VISA Direct void requires enablement |
| 2   | No disputes or chargebacks API                             | Handle manually with Wompi                                         |
| 3   | No payouts or split payments                               | A single merchant receives each charge                             |
| 4   | No server-side idempotency                                 | Use `idExterno` and reconcile by lookup or webhook                 |
| 5   | No settlements API                                         | Wompi panel exports                                                |
| 6   | No sandbox                                                 | Per-business development mode, simulated with CVV `111`            |
| 7   | Webhooks only for successful transactions                  | Query `GET /TransaccionCompra/{id}`                                |
| 8   | CVV required for every tokenized charge                    | `EnlacePagoRecurrente` with manual affiliation                     |
| 9   | USD only                                                   | Amounts are in US dollars                                          |
| 10  | Amex excluded on the non-3DS route                         | Use 3DS or a payment link                                          |
| 11  | Nequi, VISA Direct, and non-3DS charges require enablement | Contact Wompi support                                              |
| 12  | `recurring.get()` answers 403 in development mode          | Use `recurring.list()` (a new link lands on the last page)         |
| 13  | The Wompi Guatemala and Panama hosts do not exist          | Only El Salvador (`region: "sv"`) is supported                     |

---

## 1. No refund or card void API

There is no endpoint to refund or void a credit or debit card charge. The SDK exposes no `transactions.refund` or equivalent.

- **Refunds**: handled manually from the Wompi panel.
- **VISA Direct void**: the only void endpoint in the API is `PUT /TransaccionCompra/visa-direct/{idTransaccion}/anular`, and it only applies to transactions created through VISA Direct, which additionally requires enablement by support.
- Bitcoin, Quick Pay, and QR Wompi transactions expose no refunds either.

## 2. No disputes or chargebacks API

The API exposes no dispute or chargeback endpoints or webhooks. If a cardholder opens a dispute, the merchant learns about it through Wompi's channels (email or the support team), not through the API.

## 3. No payouts or split payments

Wompi settles 100% of the charge to the merchant that owns the account. There are no endpoints to:

- pay third parties (payouts),
- split a charge across multiple merchants (split payments / marketplace),
- transfer to an arbitrary bank account.

## 4. No server-side idempotency

The SDK generates an `Idempotency-Key` header on every mutating operation (`POST`, `PUT`, `DELETE`), but **Wompi does not process it**: there is no server-side deduplication. If you retry a `POST` after a timeout, you may create a second transaction.

- Use `idExterno` (up to 50 characters) to correlate your order with the transaction; the API returns it in the response and includes it in reports. The SDK exposes it in `quickPay.create`, `transactions.create`, `transactions.create3DS`, and `transactions.createVisaDirect`.
- Before retrying a charge, look the transaction up by ID or wait for the webhook.
- The SDK **does not automatically retry** write operations (`POST`/`PUT`/`PATCH`/`DELETE`): a timeout may have created the transaction server-side (for example, `POST /Tokenizacion` takes ~31s and its token is created even if the client aborts). Only `GET` is retried by default, on network errors and `5xx`/`429`. If you need to retry a write, do it manually after confirming the state with a read.

## 5. No settlements API

There is no settlement, liquidation, or bank reconciliation endpoint. `wompi.statistics.daily()` only returns daily aggregates (`montoTotalDiario`, `transaccionesAprobadasDelDia`, `transaccionesDeclinadasDelDia`). Settlement reports are downloaded from the Wompi panel.

## 6. No sandbox: development mode is per business

There is no test host or _sandbox_ credentials. To test:

1. In the Wompi panel, set the business to **development mode**.
2. By default, every transaction for that business is authorized as successful and **is not charged**.
3. To simulate a decline, send CVV `111` on a normal payment. This **does not work with 3DS**. It does not apply to `POST /TransaccionCompra/TokenizadaSin3Ds` either: that endpoint approves the charge even when you send `cvv: "111"` (verified against the live API) — CVV `111` only declines through the payment interface.
4. The 3DS flow **only works while the business is in production**: in development mode, `POST /TransaccionCompra/3Ds` answers `400 AplicativoDebeEstarProductivo`.
5. Test transactions do not appear in the panel reports.

### How to detect development mode

Do not use `esReal` for this: in a check against the live API (2026-09-27) with the business in development mode, the API responses and the transaction detail came back with **`esReal: true`** while the message read "Esta no es una transacción real…". The reliable flag is **`estaProductivo`** from `business.get()` (or `GET /Aplicativo`): it is `false` while the business is in development.

| Flag             | Where                                                         | Reliable to detect development mode?                         |
| ---------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| `estaProductivo` | `business.get()` / `GET /Aplicativo`, `/EnlacePago` responses | **Yes**                                                      |
| `EsProductiva`   | Webhook payload                                               | Not independently verified; do not use it as the only signal |
| `esReal`         | API responses and transaction detail                          | **No**: it came back `true` in development mode              |

:::danger
To decide whether a transaction is real, check the application's `estaProductivo` before charging — not the transaction's `esReal` flag.
:::

## 7. Webhooks: successful transactions only

Wompi only notifies **successful (approved) transactions**. There are no events for:

- declined or pending transactions,
- refunds, voids, or disputes,
- subscription lifecycle (creation, renewal, cancellation).

In the payload, `ResultadoTransaccion` arrives as `ExitosaAprobada`. The `@wompikit/webhooks` parser handles other values defensively, but Wompi does not emit them in practice.

Additionally:

- The webhook is signed with the `wompi_hash` header: hex HMAC-SHA256 of the **raw body**, using your application's API Secret as the key.
- Respond `200` quickly. Wompi states that delivery retries exist, but **publishes no policy** (attempt count or intervals). Do not treat the webhook as your only source of truth: reconcile with `GET /TransaccionCompra/{id}`.

## 8. Tokenized charges always require the CVV

Tokenizing a card (`POST /Tokenizacion`) lets you reuse it for later charges, but **every charge still requires the CVV** (`POST /TransaccionCompra/TokenizadaSin3Ds`). There is no unattended recurring charge endpoint (no CVV-less charge).

`transactions.createTokenized()` requires `cvv` (the published OpenAPI DTO does not declare it, but the live API processes it). For subscriptions, use `EnlacePagoRecurrente`: create the link with `wompi.recurring.create()`, share `urlEnlace`, and the customer affiliates manually by accepting the terms. The charge runs on the configured `diaDePago`.

## 9. USD only

All API amounts are in US dollars. Bitcoin is accepted as a payment method but settles in USD. There is no multi-currency support.

## 10. Amex excluded on the non-3DS route

The `POST /TransaccionCompra` endpoint validates that the card number does not start with `3` (`TarjetaDto.numeroTarjeta`), which excludes American Express on that route. If you need to accept Amex, use the 3DS flow or a payment link.

## 11. Nequi, VISA Direct, and non-3DS charges require enablement

The `POST /TransaccionCompra/Nequi` and `POST /TransaccionCompra/visa-direct` endpoints exist in the OpenAPI spec, but require prior enablement by Wompi support. The SDK exposes VISA Direct (`transactions.createVisaDirect()` and `transactions.cancelVisaDirect()`); Nequi still has no SDK resource.

The same applies to `POST /TransaccionCompra` (direct charge without 3DS): for a business without enablement it answers `403` (verified against the live API). If you can choose, use the [3DS flow](/en/guides/transactions#create-a-transaction-with-3d-secure) or a [payment link](/en/guides/payment-links).

## 12. `recurring.get()` answers 403 (observed in development mode)

In the verification against the live API (2026-09-27) with a development-mode application, `GET /EnlacePagoRecurrente/{id}` answered **403 with an empty body**, even though the link had been created successfully with `recurring.create()` (200) and the module's **list** endpoint works. The endpoint exists in the OpenAPI spec and the SDK exposes it as `wompi.recurring.get()`.

Honest caveat: the `403` may be specific to that application's permissions; Wompi does not document this behavior, so verify your own application before assuming it applies.

**Workaround**: use `recurring.list()` (`GET /EnlacePagoRecurrente`), which returns the links with **numeric** `monto` and `diaDePago`. Newly created links land on the **last page**: the order is ascending by creation date, so page to the end to find them.

:::note
For payment links, the merchant identifier does not come back as `identificadorEnlaceComercio`: `GET /EnlacePago/{id}` returns it in `nombreEnlace`, which is where `paymentLinks.update()` recovers it from (the PUT requires both `nombreProducto` and `identificadorEnlaceComercio`).
:::

## 13. The Wompi Guatemala and Panama hosts do not exist

The SDK accepts `region: "sv" | "gt" | "pa"`, but only El Salvador has real hosts. Verified with `dig` on **2026-10-06**: `id.wompi.gt` and `id.wompi.pa` **do not resolve** (NXDOMAIN), and `api.wompi.gt` / `api.wompi.pa` answer from CloudFront with `403` (they belong to a different service, not this API). Without an identity server there is no token, so those regions cannot authenticate.

That is why `getRegionEndpoints("gt" | "pa")` throws a `WompiError` with code `WOMPIKIT_CONFIG_INVALID` instead of returning URLs that would only fail later, and why `isSupportedRegion(region)` / `RegionMetadata.supported` let you check it without throwing. If you ever have working GT/PA hosts, pass **both** `apiBaseUrl` and `authBaseUrl` (or the legacy `baseUrl`) to keep using them.

---

## What you can do

| Need                                         | How to solve it                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| Charge cards without handling sensitive data | [Payment Links](/en/guides/payment-links)                                        |
| Recurring charges                            | [Recurring Payments](/en/guides/recurring) with manual affiliation               |
| Confirm a payment succeeded                  | [Webhooks](/en/guides/webhooks) + [Transactions](/en/guides/transactions) lookup |
| Test the integration without charging        | Per-business development mode (see above)                                        |
| Reconcile sales                              | `statistics.daily()` + panel exports                                             |
