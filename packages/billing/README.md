# @wompikit/billing

Production-grade SaaS billing, subscription lifecycle, proration, and dunning engine for Wompi Central America.

## Known limitation: unattended charges with a stored token

Wompi SV exposes **no unattended token charge endpoint**:

- `Quick-pay` only generates a QR that the customer must scan, so it cannot charge a stored token.
- `TokenizadaSin3Ds` charges a tokenized card but requires a CVV per charge.
- `EnlacePagoRecurrente` requires a manual affiliation step by the customer.

Because of this, `BillingEngine.executeCharge()` **fails fast without calling the Wompi API**
when a customer only has a `defaultTokenId`, returning
`{ success: false, error: BillingChargeUnsupportedError }` (`code: "BILLING_CHARGE_UNSUPPORTED"`).
The public subscription/dunning contracts are unchanged: the invoice stays `open` and the
subscription follows the normal dunning flow.

To charge customers today, provide a `chargeCustomer` callback in `BillingConfig` that implements
one of the supported flows above.

A billing redesign around the supported Wompi SV charge flows is pending (**P3**).

## License

MIT
