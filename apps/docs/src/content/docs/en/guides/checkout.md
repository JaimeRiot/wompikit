---

title: Checkout
description: Complete checkout with cart, coupons, shipping, card tokenization and confirmation screen using @wompikit/checkout.
---

`@wompikit/checkout` is a drop-in checkout: multi-item cart, coupons, shipping options, taxes, customer form, card tokenization and a confirmation screen.

## Installation

```bash
pnpm add @wompikit/checkout @wompikit/react @wompikit/types
```

:::note
The packages are not published on npm yet. In the meantime, link the monorepo packages with `link:` and `overrides` (see [Installation](/en/getting-started/installation)) or try it in the playground (`pnpm --filter @wompikit/playground dev`).
:::

Import the React and checkout styles:

```typescript
import "@wompikit/react/styles/wompi-theme.css";
import "@wompikit/checkout/styles/checkout.css";
```

## Basic usage

```tsx
import { CheckoutProvider, WompiCheckout } from "@wompikit/checkout";
import { WompiProvider } from "@wompikit/react";

const items = [
  { id: "prod-1", name: "Highland coffee", unitPrice: 16.5, quantity: 1 },
  { id: "prod-2", name: "Ceramic mug", unitPrice: 9, quantity: 2 },
];

const shippingOptions = [
  { id: "std", name: "Standard shipping", amount: 3.5, estimatedDays: "1 to 2 business days" },
  { id: "express", name: "Express shipping", amount: 6, estimatedDays: "Today before 6:00 p.m." },
];

<WompiProvider clientId={clientId} clientSecret={clientSecret} locale="en">
  <CheckoutProvider
    initialItems={items}
    shippingOptions={shippingOptions}
    taxRate={0.13}
    currency="USD"
  >
    <WompiCheckout
      title="My store"
      validateCoupon={async (code) => {
        if (code === "SUMMER10") return { code, type: "percentage", value: 10 };
        if (code === "FREESHIP") return { code, type: "fixed", value: 5 };
        return null;
      }}
      onProcessPayment={async ({ token, total, customerEmail }) => {
        const res = await fetch("/api/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: token.token, total, customerEmail }),
        });
        return res.json(); // { success, authCode?, message? }
      }}
    />
  </CheckoutProvider>
</WompiProvider>;
```

:::danger
Passing `clientSecret` to `WompiProvider` in the browser exposes the secret. In production, pass a `client` connected to your backend or use a payment link or hosted checkout.
:::

## Who approves the payment

`WompiCheckout` never approves a payment by itself:

| `onProcessPayment` | `simulatePayment` | Result                                                                   |
| ------------------ | ----------------- | ------------------------------------------------------------------------ |
| provided           | ignored           | Your handler decides: approved, declined or error.                       |
| missing            | `false` (default) | Visible error: the merchant has no payment handler enabled.              |
| missing            | `true`            | Simulated approval, labelled in the UI as "Simulation — no real charge". |

`simulatePayment` is an explicit opt-in for demos, playgrounds and tests; it must not be used in production. The `onProcessPayment` handler receives the token, the total and the customer email, and must charge in your backend with `@wompikit/core`. The definitive confirmation arrives through a webhook validated with `@wompikit/webhooks`.

## WompiCheckout props

| Prop               | Type                                                                                     | Description                              |
| ------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------- |
| `onProcessPayment` | `(params: { token, total, customerEmail }) => Promise<{ success, authCode?, message? }>` | Real payment handler.                    |
| `simulatePayment`  | `boolean` (default `false`)                                                              | Explicit simulation for demos and tests. |
| `validateCoupon`   | `(code: string) => Promise<Coupon \| null> \| Coupon \| null`                            | Resolves a valid coupon or `null`.       |
| `title`            | `string`                                                                                 | Title shown in the header.               |
| `logoUrl`          | `string`                                                                                 | Merchant logo.                           |
| `className`        | `string`                                                                                 | Extra class for the container.           |

`CheckoutModal` wraps `WompiCheckout` and adds `isOpen` and `onClose` to show it in a dialog.

## CheckoutProvider

| Prop                  | Type                    | Description                                          |
| --------------------- | ----------------------- | ---------------------------------------------------- |
| `initialItems`        | `CartItem[]`            | Initial cart items.                                  |
| `shippingOptions`     | `ShippingOption[]`      | Shipping options; the first one is selected.         |
| `taxRate`             | `number`                | Tax rate as a fraction (for example `0.13` for 13%). |
| `currency`            | `string`                | Displayed currency; defaults to `"USD"`.             |
| `initialCustomerInfo` | `Partial<CustomerInfo>` | Initial customer data.                               |

```typescript
interface CartItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  description?: string;
  imageUrl?: string;
  sku?: string;
  metadata?: Record<string, unknown>;
}

interface ShippingOption {
  id: string;
  name: string;
  amount: number;
  estimatedDays?: string;
  description?: string;
}

interface Coupon {
  code: string;
  type: "percentage" | "fixed";
  value: number;
  minOrderAmount?: number;
  maxDiscount?: number;
  description?: string;
}
```

Calculations use integer cents to avoid floating point errors. The discount is applied first, tax is calculated on the discounted base and shipping is added at the end. The summary includes both dollar and cent values (`subtotalCents`, `discountCents`, `shippingCents`, `taxCents`, `totalCents`).

## Individual pieces

If you need your own layout, `useWompiCheckout()` exposes the cart state and actions (`items`, `addItem`, `removeItem`, `updateQuantity`, `clearCart`), coupons (`coupon`, `couponError`, `applyCoupon`, `removeCoupon`), shipping (`shippingOptions`, `selectedShipping`, `selectShipping`), customer (`customerInfo`, `updateCustomerInfo`), current step (`step`, `setStep`, `nextStep`, `prevStep`) and summary (`summary`). You can also use `calculateCheckoutSummary()` directly.

The standalone components `CheckoutProgress`, `CartItemList`, `CouponInput`, `ShippingSelector`, `CustomerForm` and `CheckoutSummary` are exported so you can compose a custom interface. The repository playground (`apps/playground`) shows the full checkout with the `VERANO10` and `ENVIOGRATIS` coupons and test card `4111 1111 1111 1111`.
