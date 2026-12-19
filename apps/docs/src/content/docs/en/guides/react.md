---

title: React components
description: WompiProvider, card form, 3D Secure, payment status and hooks from @wompikit/react.
---

`@wompikit/react` provides the UI components and hooks for Wompi El Salvador payments: a card form with validation, 3D Secure verification, transaction status and a quick pay button.

## Installation

```bash
pnpm add @wompikit/react @wompikit/core @wompikit/types
```

:::note
The packages are not published on npm yet. In the meantime, link `packages/react`, `packages/core` and `packages/types` with `link:` and add their entries to `overrides` in `pnpm-workspace.yaml` (see [Installation](/en/getting-started/installation)), or try the components in the repository playground (`pnpm --filter @wompikit/playground dev`).
:::

Requires React 18 or higher. Import the styles once in your entry point:

```typescript
import "@wompikit/react/styles/wompi-theme.css";
```

The components use CSS variables (`--wompi-primary`, `--wompi-radius`, `--wompi-error`, etc.) that you can override in your stylesheet.

## WompiProvider

Every component and hook reads the client from the context created by `WompiProvider`.

```tsx
import { WompiCardForm, WompiProvider } from "@wompikit/react";

<WompiProvider clientId={clientId} clientSecret={clientSecret} region="sv" locale="en">
  <WompiCardForm onSuccess={(token) => console.log(token.token)} />
</WompiProvider>;
```

| Prop           | Type           | Description                                                                |
| -------------- | -------------- | -------------------------------------------------------------------------- |
| `client`       | `WompiClient`  | Existing client. When provided, `clientId` and `clientSecret` are ignored. |
| `clientId`     | `string`       | Client ID from the Wompi application.                                      |
| `clientSecret` | `string`       | Client Secret from the Wompi application.                                  |
| `region`       | `"sv"`         | Wompi region; defaults to `"sv"`.                                          |
| `locale`       | `"es" \| "en"` | Language for labels and messages; defaults to `"es"`.                      |

:::danger
Passing `clientSecret` to `WompiProvider` in the browser exposes the secret. In production, pass a `client` connected to your backend or use a payment link or hosted checkout.
:::

## WompiCardForm

Validates the card number with Luhn, the expiration date and the CVV before calling `tokenization.create()`. The result is delivered to `onSuccess` as `TokenizeCardOutput` (`token` and `tarjetaEnmascarada`).

```tsx
<WompiCardForm
  submitText="Tokenize card"
  onSuccess={(token) => console.log(token.token, token.tarjetaEnmascarada)}
  onError={(error) => console.error(error.message)}
/>;
```

| Prop         | Type                                  | Description                                   |
| ------------ | ------------------------------------- | --------------------------------------------- |
| `onSuccess`  | `(token: TokenizeCardOutput) => void` | Receives the token and masked card.           |
| `onError`    | `(error: Error) => void`              | Receives validation or network errors.        |
| `submitText` | `string`                              | Button text; defaults to the active language. |
| `className`  | `string`                              | Extra class for the form.                     |
| `disabled`   | `boolean`                             | Disables the fields and the button.           |

Send the generated token to your backend to charge the transaction. See [Card tokenization](/en/guides/tokenization) for the one-CVV-per-charge limit.

## WompiThreeDsChallenge

Shows the 3D Secure challenge in an iframe and waits for the `WOMPI_3DS_COMPLETE` message sent by the bank page. It only accepts messages whose `origin` matches `expectedOrigin` (or the origin of `challengeUrl`) and that come from its own iframe.

```tsx
<WompiThreeDsChallenge
  isOpen={showChallenge}
  challengeUrl={urlCompletarPago3Ds}
  onSuccess={() => setStatus("Authentication completed")}
  onFailure={(reason) => setError(reason)}
  onClose={() => setShowChallenge(false)}
/>;
```

| Prop             | Type                       | Description                                                                      |
| ---------------- | -------------------------- | -------------------------------------------------------------------------------- |
| `challengeUrl`   | `string`                   | Challenge URL returned by the API when creating the transaction.                 |
| `isOpen`         | `boolean`                  | Controls whether the challenge is visible.                                       |
| `onSuccess`      | `() => void`               | Authentication completed.                                                        |
| `onFailure`      | `(reason: string) => void` | Authentication failed.                                                           |
| `onClose`        | `() => void`               | The challenge was closed.                                                        |
| `expectedOrigin` | `string`                   | Allowed origin for the bridge message; defaults to the origin of `challengeUrl`. |
| `title`          | `string`                   | Dialog title.                                                                    |

## WompiStatus

Shows a transaction result with labels in the active language. It accepts a status directly or a `TransactionDetail` object.

```tsx
<WompiStatus status="ExitosaAprobada" authCode="AUTH-123" cardLast4="1111" />;
```

Props: `status`, `transaction`, `authCode`, `cardLast4`, `message` and `className`. When there is neither a status nor a transaction, it renders nothing.

## WompiRedirectHandler

For return pages after a Wompi redirect. It reads the transaction identifier from the URL (`idTransaccion`, `IdTransaccion` or `id_transaccion`), fetches the transaction from the API and calls `onApproved` or `onDeclined`.

```tsx
<WompiRedirectHandler
  onApproved={(tx) => console.log("Approved", tx.idTransaccion)}
  onDeclined={(tx) => console.log("Declined", tx.resultadoTransaccion)}
/>;
```

:::caution
This component does not validate the `hash` parameter on the return URL, because doing so requires the API Secret. Validate it on your server with `verifyRedirectHash()` or `assertRedirectHash()` from `@wompikit/webhooks` before trusting any other parameter. See [Webhooks and signature](/en/guides/webhooks).
:::

## WompiQuickPayButton

Ready-to-use button to start a quick payment. It accepts `amount` (USD), `text`, `onClick`, `disabled`, `isLoading` and `className`.

## Hooks

| Hook                             | Returns                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useWompiContext()`              | `{ client, region, locale }` from the provider.                                                                                                                                 |
| `useWompiClient()`               | The provider's `WompiClient`.                                                                                                                                                   |
| `useWompiCard()`                 | Card form state and validation, plus `tokenize()` and `reset()`.                                                                                                                |
| `usePaymentLink(options?)`       | `link`, `isLoading`, `error`, `createLink(input)` and `fetchLink(id)`.                                                                                                          |
| `useTransactionStatus(options?)` | `transaction`, `status`, `isApproved`, `isDeclined`, `isPending`, `isLoading`, `error` and `refetch()`. Accepts `idTransaccion`, `pollIntervalMs`, `onSuccess` and `onDecline`. |

## From browser to server

The UI only tokenizes the card or displays statuses. The charge happens in your backend with `@wompikit/core`, and the definitive confirmation arrives through a webhook validated with `@wompikit/webhooks`. For a complete checkout flow with cart, coupons and shipping, use [`@wompikit/checkout`](/en/guides/checkout).
