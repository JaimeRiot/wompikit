# @wompikit/checkout

Hosted-style, drop-in checkout experience for Wompi Central America: multi-item cart, coupon
engine, shipping calculator, card tokenization UI and confirmation screen.

## Install

```bash
pnpm add @wompikit/checkout @wompikit/react @wompikit/types
```

## Usage

```tsx
import { CheckoutProvider, WompiCheckout } from "@wompikit/checkout";
import { WompiProvider } from "@wompikit/react";

<WompiProvider clientId={WOMPI_CLIENT_ID} clientSecret={WOMPI_CLIENT_SECRET}>
  <CheckoutProvider initialItems={items} shippingOptions={shippingOptions} taxRate={0.13}>
    <WompiCheckout
      title="Mi Tienda"
      onProcessPayment={async ({ token, total, customerEmail }) => {
        // Charge through your backend with @wompikit/core
        const res = await fetch("/api/pay", {
          method: "POST",
          body: JSON.stringify({ token: token.token, total, customerEmail }),
        });
        return res.json(); // { success, authCode?, message? }
      }}
    />
  </CheckoutProvider>
</WompiProvider>;
```

## Payment behaviour

`WompiCheckout` **never approves a payment by itself**:

| `onProcessPayment` | `simulatePayment` | Result                                                                              |
| ------------------ | ----------------- | ----------------------------------------------------------------------------------- |
| provided           | ignored           | Your handler decides (approved / declined / error).                                  |
| missing            | `false` (default) | Visible failure: "el checkout no tiene un manejador de pagos (onProcessPayment)".    |
| missing            | `true`            | Simulated approval, explicitly labelled "Simulación — sin cargo real" in the UI.     |

`simulatePayment` is an explicit opt-in for demos, playgrounds and tests. It must not be used in
production flows. In v1.0.0 the component silently approved a random `AUTH-XXXXXX` payment when no
handler was provided; that implicit behaviour was removed (breaking change, v2.0.0).

## Props

| Prop               | Type                                                                                            | Description                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `onProcessPayment` | `(params: { token, total, customerEmail }) => Promise<{ success, authCode?, message? }>`          | Real payment handler.                                                  |
| `simulatePayment`  | `boolean` (default `false`)                                                                      | Opt-in simulation for demos/tests, always labelled in the UI.          |
| `validateCoupon`   | `(code: string) => Promise<Coupon \| null> \| Coupon \| null`                                     | Coupon resolver.                                                       |
| `title`            | `string`                                                                                         | Merchant title shown in the header.                                    |
| `logoUrl`          | `string`                                                                                         | Merchant logo.                                                         |
| `className`        | `string`                                                                                         | Extra class for the container.                                         |

## License

MIT
