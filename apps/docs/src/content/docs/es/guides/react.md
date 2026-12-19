---

title: Componentes de React
description: WompiProvider, formulario de tarjeta, 3D Secure, estados de pago y hooks de @wompikit/react.
---

`@wompikit/react` incluye los componentes y hooks de interfaz para pagos con Wompi El Salvador: formulario de tarjeta con validación, verificación 3D Secure, estado de transacción y botón de pago rápido.

## Instalación

```bash
pnpm add @wompikit/react @wompikit/core @wompikit/types
```

:::note
Los paquetes aún no están publicados en npm. Mientras tanto, enlaza `packages/react`, `packages/core` y `packages/types` con `link:` y añade sus entradas en `overrides` de `pnpm-workspace.yaml` (consulta [Instalación](/es/getting-started/installation)), o prueba los componentes en el playground del repositorio (`pnpm --filter @wompikit/playground dev`).
:::

Requiere React 18 o superior. Importa los estilos una vez en tu punto de entrada:

```typescript
import "@wompikit/react/styles/wompi-theme.css";
```

Los componentes usan variables CSS (`--wompi-primary`, `--wompi-radius`, `--wompi-error`, etc.) que puedes sobrescribir en tu hoja de estilos.

## WompiProvider

Todos los componentes y hooks leen el cliente del contexto que crea `WompiProvider`.

```tsx
import { WompiCardForm, WompiProvider } from "@wompikit/react";

<WompiProvider clientId={clientId} clientSecret={clientSecret} region="sv" locale="es">
  <WompiCardForm onSuccess={(token) => console.log(token.token)} />
</WompiProvider>;
```

| Prop           | Tipo           | Descripción                                                            |
| -------------- | -------------- | ---------------------------------------------------------------------- |
| `client`       | `WompiClient`  | Cliente ya construido. Si se pasa, ignora `clientId` y `clientSecret`. |
| `clientId`     | `string`       | Client ID del aplicativo de Wompi.                                     |
| `clientSecret` | `string`       | Client Secret del aplicativo.                                          |
| `region`       | `"sv"`         | Región de Wompi; por defecto `"sv"`.                                   |
| `locale`       | `"es" \| "en"` | Idioma de las etiquetas y mensajes; por defecto `"es"`.                |

:::danger
Pasar `clientSecret` a `WompiProvider` en el navegador expone el secreto. En producción, pasa un `client` conectado a tu backend o usa un enlace de pago o el checkout alojado.
:::

## WompiCardForm

Valida el número de tarjeta con Luhn, el vencimiento y el CVV antes de llamar a `tokenization.create()`. El resultado se entrega en `onSuccess` como `TokenizeCardOutput` (`token` y `tarjetaEnmascarada`).

```tsx
<WompiCardForm
  submitText="Tokenizar tarjeta"
  onSuccess={(token) => console.log(token.token, token.tarjetaEnmascarada)}
  onError={(error) => console.error(error.message)}
/>;
```

| Prop         | Tipo                                  | Descripción                                                   |
| ------------ | ------------------------------------- | ------------------------------------------------------------- |
| `onSuccess`  | `(token: TokenizeCardOutput) => void` | Recibe el token y la tarjeta enmascarada.                     |
| `onError`    | `(error: Error) => void`              | Recibe el error de validación o de red.                       |
| `submitText` | `string`                              | Texto del botón; si se omite, usa el texto del idioma activo. |
| `className`  | `string`                              | Clase adicional para el formulario.                           |
| `disabled`   | `boolean`                             | Deshabilita los campos y el botón.                            |

El token generado debe enviarse a tu backend para cobrar la transacción. Consulta [Tokenización de tarjetas](/es/guides/tokenization) para el límite de un CVV por cobro.

## WompiThreeDsChallenge

Muestra el desafío 3D Secure en un iframe y espera el mensaje `WOMPI_3DS_COMPLETE` que envía la página del banco. Solo acepta mensajes cuyo `origin` coincida con `expectedOrigin` (o con el origen de `challengeUrl`) y que vengan de su propio iframe.

```tsx
<WompiThreeDsChallenge
  isOpen={showChallenge}
  challengeUrl={urlCompletarPago3Ds}
  onSuccess={() => setEstado("Autenticación completada")}
  onFailure={(reason) => setError(reason)}
  onClose={() => setShowChallenge(false)}
/>;
```

| Prop             | Tipo                       | Descripción                                                                     |
| ---------------- | -------------------------- | ------------------------------------------------------------------------------- |
| `challengeUrl`   | `string`                   | URL del desafío que devuelve la API al crear la transacción.                    |
| `isOpen`         | `boolean`                  | Controla si el desafío está visible.                                            |
| `onSuccess`      | `() => void`               | La autenticación se completó.                                                   |
| `onFailure`      | `(reason: string) => void` | La autenticación falló.                                                         |
| `onClose`        | `() => void`               | Se cerró el desafío.                                                            |
| `expectedOrigin` | `string`                   | Origen permitido para el mensaje del puente; por defecto, el de `challengeUrl`. |
| `title`          | `string`                   | Título del diálogo.                                                             |

## WompiStatus

Muestra el resultado de una transacción con las etiquetas del idioma activo. Acepta un estado directo o un objeto `TransactionDetail`.

```tsx
<WompiStatus status="ExitosaAprobada" authCode="AUTH-123" cardLast4="1111" />;
```

Props: `status`, `transaction`, `authCode`, `cardLast4`, `message` y `className`. Si no hay estado ni transacción, no renderiza nada.

## WompiRedirectHandler

Para páginas de retorno después de una redirección de Wompi. Lee el identificador de la transacción de la URL (`idTransaccion`, `IdTransaccion` o `id_transaccion`), consulta la transacción en la API y llama a `onApproved` u `onDeclined`.

```tsx
<WompiRedirectHandler
  onApproved={(tx) => console.log("Aprobada", tx.idTransaccion)}
  onDeclined={(tx) => console.log("Declinada", tx.resultadoTransaccion)}
/>;
```

:::caution
Este componente no valida el parámetro `hash` de la URL de retorno, porque hacerlo requiere el API Secret. Valídalo en tu servidor con `verifyRedirectHash()` o `assertRedirectHash()` de `@wompikit/webhooks` antes de confiar en cualquier otro parámetro. Consulta [Webhooks y firma](/es/guides/webhooks).
:::

## WompiQuickPayButton

Botón listo para iniciar un pago rápido. Recibe `amount` (USD), `text`, `onClick`, `disabled`, `isLoading` y `className`.

## Hooks

| Hook                             | Devuelve                                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useWompiContext()`              | `{ client, region, locale }` del provider.                                                                                                                                 |
| `useWompiClient()`               | El `WompiClient` del provider.                                                                                                                                             |
| `useWompiCard()`                 | Estado y validación del formulario de tarjeta, más `tokenize()` y `reset()`.                                                                                               |
| `usePaymentLink(options?)`       | `link`, `isLoading`, `error`, `createLink(input)` y `fetchLink(id)`.                                                                                                       |
| `useTransactionStatus(options?)` | `transaction`, `status`, `isApproved`, `isDeclined`, `isPending`, `isLoading`, `error` y `refetch()`. Acepta `idTransaccion`, `pollIntervalMs`, `onSuccess` y `onDecline`. |

## Del navegador al servidor

La interfaz solo tokeniza la tarjeta o muestra estados. El cobro se hace en tu backend con `@wompikit/core`, y la confirmación definitiva llega por webhook validado con `@wompikit/webhooks`. Para un flujo completo de checkout con carrito, cupones y envío, usa [`@wompikit/checkout`](/es/guides/checkout).
