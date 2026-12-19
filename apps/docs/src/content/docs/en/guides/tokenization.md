---

title: Card tokenization
description: How to turn card details into a token with WompiKit and what limits apply.
---

Tokenization replaces card details with a token that a merchant can store for later charges. In Wompi it is handled by `POST /Tokenizacion`, exposed through `wompi.tokenization`.

:::caution
`POST /Tokenizacion` requires the application's Client Secret. Call it from your server and never expose the secret in the browser. To charge in the browser, use a payment link or the hosted checkout.
:::

## Create a token

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
});

const token = await wompi.tokenization.create({
  numeroTarjeta: "4111111111111111",
  cvv: "123",
  mesVencimiento: 12,
  anioVencimiento: 2028,
  nombreEnTarjeta: "Carlos Martínez",
});

console.log("Token:", token.token);
console.log("Card:", token.tarjetaEnmascarada);
```

`create()` validates the body with Zod before sending it: 13 to 19 digits, a 3 or 4 digit CVV, a month from 1 to 12 and a year from 2024 onward. It returns `token` and `tarjetaEnmascarada`; either one may be `null` if Wompi does not provide it.

:::note
In a live API test (2026-09-27), `POST /Tokenizacion` took about 31 seconds. The SDK does not automatically retry write operations: after a timeout, check the current state before retrying so you do not create duplicate tokens.
:::

## List and delete tokens

```typescript
const page = await wompi.tokenization.list({ page: 1, pageSize: 20 });

for (const card of page.resultado ?? []) {
  console.log(card.tokenId, card.tarjetaEnmascarada);
}

await wompi.tokenization.delete("tok_123");
```

`list()` returns the actual paginated response from `GET /Tokenizacion` with the Spanish field names serialized by the API (`tokenId`, `providerId`, `tarjetaEnmascarada`, `fechaCreacion`). `delete(tokenId)` calls `DELETE /Tokenizacion/{tokenId}`; the specification does not define a response body.

## React form

`@wompikit/react` includes `WompiCardForm`, which validates the card number (Luhn), expiration date and CVV before calling `tokenization.create()`. `onSuccess` receives the token and `onError` receives the error.

```tsx
import { WompiCardForm, WompiProvider } from "@wompikit/react";

<WompiProvider clientId={clientId} clientSecret={clientSecret} locale="en">
  <WompiCardForm
    submitText="Tokenize card"
    onSuccess={(token) => console.log(token.token)}
    onError={(error) => console.error(error.message)}
  />
</WompiProvider>;
```

:::danger
Passing `clientSecret` to `WompiProvider` in the browser exposes the secret. In production, pass a `client` backed by your server or use a payment link or the hosted checkout.
:::

## Limits

- Every charge with a tokenized card asks for the CVV again: there is no unattended recurring charge with a token (`transactions.createTokenized()` requires `cvv`). For subscriptions, use `EnlacePagoRecurrente` with customer enrollment; see [Recurring payments](/en/guides/recurring).
- Tokenization does not replace 3D Secure verification. To charge with 3D Secure, see [Transactions](/en/guides/transactions).
- See [Wompi SV API limitations](/en/guides/limitations) for the full list.
