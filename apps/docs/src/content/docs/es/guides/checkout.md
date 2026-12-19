---

title: Checkout
description: Checkout completo con carrito, cupones, envío, tokenización de tarjeta y pantalla de confirmación usando @wompikit/checkout.
---

`@wompikit/checkout` es un checkout listo para incrustar: carrito con varios productos, cupones, opciones de envío, impuestos, formulario de cliente, tokenización de tarjeta y pantalla de confirmación.

## Instalación

```bash
pnpm add @wompikit/checkout @wompikit/react @wompikit/types
```

:::note
Los paquetes aún no están publicados en npm. Mientras tanto, enlaza los paquetes del monorepo con `link:` y `overrides` (consulta [Instalación](/es/getting-started/installation)) o pruébalo en el playground (`pnpm --filter @wompikit/playground dev`).
:::

Importa los estilos de React y de checkout:

```typescript
import "@wompikit/react/styles/wompi-theme.css";
import "@wompikit/checkout/styles/checkout.css";
```

## Uso básico

```tsx
import { CheckoutProvider, WompiCheckout } from "@wompikit/checkout";
import { WompiProvider } from "@wompikit/react";

const items = [
  { id: "prod-1", name: "Café de altura", unitPrice: 16.5, quantity: 1 },
  { id: "prod-2", name: "Taza de cerámica", unitPrice: 9, quantity: 2 },
];

const shippingOptions = [
  { id: "std", name: "Envío estándar", amount: 3.5, estimatedDays: "24 a 48 horas hábiles" },
  { id: "express", name: "Envío express", amount: 6, estimatedDays: "Hoy antes de las 6:00 p. m." },
];

<WompiProvider clientId={clientId} clientSecret={clientSecret} locale="es">
  <CheckoutProvider
    initialItems={items}
    shippingOptions={shippingOptions}
    taxRate={0.13}
    currency="USD"
  >
    <WompiCheckout
      title="Mi tienda"
      validateCoupon={async (code) => {
        if (code === "VERANO10") return { code, type: "percentage", value: 10 };
        if (code === "ENVIOGRATIS") return { code, type: "fixed", value: 5 };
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
Pasar `clientSecret` a `WompiProvider` en el navegador expone el secreto. En producción, pasa un `client` conectado a tu backend o usa un enlace de pago o el checkout alojado.
:::

## Quién aprueba el pago

`WompiCheckout` nunca aprueba un pago por su cuenta:

| `onProcessPayment` | `simulatePayment`     | Resultado                                                                       |
| ------------------ | --------------------- | ------------------------------------------------------------------------------- |
| proporcionado      | se ignora             | Tu manejador decide: aprobado, rechazado o error.                               |
| ausente            | `false` (por defecto) | Error visible: el comercio no tiene habilitado el cobro.                        |
| ausente            | `true`                | Aprobación simulada, marcada en la interfaz como «Simulación — sin cargo real». |

`simulatePayment` es una opción explícita para demos, playgrounds y pruebas; no debe usarse en producción. El manejador `onProcessPayment` recibe el token, el total y el correo del cliente, y debe cobrar en tu backend con `@wompikit/core`. La confirmación definitiva llega por webhook validado con `@wompikit/webhooks`.

## Props de WompiCheckout

| Prop               | Tipo                                                                                     | Descripción                                |
| ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------ |
| `onProcessPayment` | `(params: { token, total, customerEmail }) => Promise<{ success, authCode?, message? }>` | Manejador real del cobro.                  |
| `simulatePayment`  | `boolean` (por defecto `false`)                                                          | Simulación explícita para demos y pruebas. |
| `validateCoupon`   | `(code: string) => Promise<Coupon \| null> \| Coupon \| null`                            | Resuelve un cupón válido o `null`.         |
| `title`            | `string`                                                                                 | Título visible en la cabecera.             |
| `logoUrl`          | `string`                                                                                 | Logo del comercio.                         |
| `className`        | `string`                                                                                 | Clase adicional para el contenedor.        |

`CheckoutModal` envuelve a `WompiCheckout` y añade `isOpen` y `onClose` para mostrarlo en un diálogo.

## CheckoutProvider

| Prop                  | Tipo                    | Descripción                                                    |
| --------------------- | ----------------------- | -------------------------------------------------------------- |
| `initialItems`        | `CartItem[]`            | Productos iniciales del carrito.                               |
| `shippingOptions`     | `ShippingOption[]`      | Opciones de envío; la primera queda seleccionada.              |
| `taxRate`             | `number`                | Tasa de impuesto como fracción (por ejemplo `0.13` para 13 %). |
| `currency`            | `string`                | Moneda mostrada; por defecto `"USD"`.                          |
| `initialCustomerInfo` | `Partial<CustomerInfo>` | Datos iniciales del cliente.                                   |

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

Los cálculos usan centavos enteros para evitar errores de punto flotante. El descuento se aplica primero, el impuesto se calcula sobre la base descontada y el envío se suma al final. El resumen incluye las versiones en dólares y en centavos (`subtotalCents`, `discountCents`, `shippingCents`, `taxCents`, `totalCents`).

## Piezas individuales

Si necesitas una maqueta propia, `useWompiCheckout()` expone el estado y las acciones del carrito (`items`, `addItem`, `removeItem`, `updateQuantity`, `clearCart`), cupones (`coupon`, `couponError`, `applyCoupon`, `removeCoupon`), envío (`shippingOptions`, `selectedShipping`, `selectShipping`), cliente (`customerInfo`, `updateCustomerInfo`), paso actual (`step`, `setStep`, `nextStep`, `prevStep`) y el resumen (`summary`). También puedes usar `calculateCheckoutSummary()` directamente.

Los componentes sueltos `CheckoutProgress`, `CartItemList`, `CouponInput`, `ShippingSelector`, `CustomerForm` y `CheckoutSummary` se exportan para componer una interfaz a medida. El playground del repositorio (`apps/playground`) muestra el checkout completo con cupones `VERANO10` y `ENVIOGRATIS` y la tarjeta de prueba `4111 1111 1111 1111`.
