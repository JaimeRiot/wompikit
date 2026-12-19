---

## "@wompikit/checkout": major

⚠️ BREAKING: `WompiCheckout` no longer approves a simulated payment when `onProcessPayment` is missing.

- **No implicit mock approvals.** When no `onProcessPayment` handler is provided, the checkout now ends in a visible error ("Pago No Procesado" with an explicit "el checkout no tiene un manejador de pagos" message) instead of silently approving a random `AUTH-XXXXXX` payment.
- **New `simulatePayment` prop (default `false`).** Demos, playgrounds and tests must opt in explicitly. When enabled without a handler, the checkout approves a simulated payment labelled "Simulación — sin cargo real" and uses a `SIM-` prefixed authorization code, so a simulation can never be confused with a real charge. The payment step also shows a "Modo demo" notice before paying.
- `apps/playground` now passes `simulatePayment` explicitly and labels the demo in its UI.
