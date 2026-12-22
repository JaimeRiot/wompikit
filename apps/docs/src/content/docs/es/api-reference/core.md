---

title: "@wompikit/core"
description: Referencia de la clase WompiClient, sus recursos y utilidades en @wompikit/core.
---

`@wompikit/core` es el núcleo de comunicación HTTP y orquestación de recursos para la API de Wompi El Salvador.

## Clase `WompiClient`

### Constructor

```typescript
new WompiClient(config: WompiClientConfig)
```

```typescript
export interface WompiClientConfig {
  clientId: string;
  clientSecret: string;
  region?: "sv" | "gt" | "pa"; // Por defecto: "sv"; gt/pa lanzan WOMPIKIT_CONFIG_INVALID salvo que se indiquen apiBaseUrl y authBaseUrl
  audience?: string; // Por defecto: "wompi_api"
  baseUrl?: string; // Sobrescribe el API REST y el servidor OAuth (compatibilidad); sin valor por defecto
  apiBaseUrl?: string; // Sobrescribe solo la URL del API REST (tiene prioridad sobre baseUrl)
  authBaseUrl?: string; // Sobrescribe solo la URL del servidor OAuth (tiene prioridad sobre baseUrl)
  retry?: Partial<RetryConfig>;
  timeoutMs?: number; // Por defecto: 60000 (60 s)
  fetch?: typeof fetch;
  onRequest?: (req: Request) => void;
  onResponse?: (res: Response) => void;
  onError?: (err: WompiError) => void;
}
```

`baseUrl`, `apiBaseUrl` y `authBaseUrl` deben usar `https:` (o `http://localhost` para desarrollo local); cualquier otra URL emite un `console.warn`. `apiBaseUrl` y `authBaseUrl` tienen prioridad sobre `baseUrl` y reemplazan solo su endpoint. Como `baseUrl` también reemplaza el servidor OAuth, apuntarlo a un proxy del API rompe la obtención del token: si solo necesitas cambiar un endpoint, usa `apiBaseUrl` y/o `authBaseUrl`. Solo `sv` es alcanzable; `gt`/`pa` lanzan `WOMPIKIT_CONFIG_INVALID` salvo que se indiquen `apiBaseUrl` y `authBaseUrl` (o `baseUrl`).

`RetryConfig` define `maxAttempts` (3 por defecto), `baseMs` (500), `maxMs` (5000), `retryableStatusCodes` (`[429, 500, 502, 503, 504]`) y `retryableMethods` (`["GET"]` por defecto).

:::caution
El SDK **solo reintenta `GET`**. Wompi no implementa idempotencia del lado del servidor (ignora `Idempotency-Key`), así que reintentar una escritura puede duplicarla: un `POST /Tokenizacion` que expira a los 60 s crea el token igualmente y el reintento crearía un segundo. Un `POST`/`PUT`/`PATCH`/`DELETE` que falle por timeout, red o `5xx`/`429` se intenta **una sola vez**; si necesitas reintentarlo, hazlo manualmente después de confirmar el estado con una consulta. Puedes ampliar `retryableMethods` si conoces endpoints seguros de repetir.
:::

### Timeouts y cancelación

- `timeoutMs` limita el intento completo: desde el envío de la petición hasta terminar de leer el cuerpo de la respuesta, incluido el cuerpo de error. Si el servidor envía las cabeceras y deja el cuerpo detenido, la petición se aborta al vencer el plazo. Un `GET` que vence durante la lectura del cuerpo se reintenta según `RetryConfig`; las escrituras no se reintentan.
- `options.signal` (`RequestOptions`) cancela una petición en curso. Si la señal ya está abortada antes de iniciar el intento, el SDK rechaza con `WompiError` (`WOMPIKIT_NETWORK_ERROR`, mensaje `Request aborted by the caller: …`) sin invocar `fetch` ni solicitar un token. Si se aborta mientras se espera el token OAuth2, la petición tampoco llega a enviarse. El listener registrado sobre la señal se retira al terminar cada intento, por lo que es seguro reutilizar una misma señal entre varias peticiones.

### Recursos Disponibles

| Propiedad            | Endpoints                               | Descripción                                                                                                                                                                                              |
| -------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wompi.paymentLinks` | `/EnlacePago`                           | Crear, listar (con filtros de vigencia, nombre, aplicativo, activo e ids), consultar, actualizar, activar/desactivar y gestionar imágenes (`multipart/form-data`, con `esPrincipal`) de enlaces de pago. |
| `wompi.recurring`    | `/EnlacePagoRecurrente`                 | Enlaces de cobro recurrente, suscriptores, desactivación y gestión de imágenes.                                                                                                                          |
| `wompi.transactions` | `/TransaccionCompra`                    | Crear (con o sin 3DS, tokenizada o VISA Direct), listar (con filtros de fechas, montos, cuenta, forma de pago, resultado, email y aplicativo), consultar y anular transferencias VISA Direct.            |
| `wompi.tokenization` | `/Tokenizacion`                         | Tokenizar tarjetas, listar las tokenizadas (paginado) y eliminarlas.                                                                                                                                     |
| `wompi.qr`           | `/TransaccionCompra/PagoQr`             | Crear y finalizar transacciones de pago con QR Wompi.                                                                                                                                                    |
| `wompi.bitcoin`      | `/TransaccionCompra/Bitcoin`            | Crear transacciones de pago con Bitcoin.                                                                                                                                                                 |
| `wompi.quickPay`     | `/TransaccionCompra/Quick-pay`          | Crear cobros Quick Pay (QR generado a partir de un enlace).                                                                                                                                              |
| `wompi.account`      | `/Cuenta`                               | Consultar la cuenta, eliminarla y actualizar su dirección.                                                                                                                                               |
| `wompi.business`     | `/Aplicativo`                           | Datos del aplicativo (`get`, `getById`) y activación de mPOS.                                                                                                                                            |
| `wompi.tapOnPhone`   | `/Cuenta/{idAplicativo}/TapOnPhone`     | Enrolar o eliminar un dispositivo Tap on Phone.                                                                                                                                                          |
| `wompi.mpos`         | `/Mpos`, `/TransaccionCompra/Mpos`      | Solicitar, registrar, activar y desactivar terminales; cobros por chip o banda; firma multipart; envío de comprobante por correo.                                                                        |
| `wompi.statistics`   | `/TransaccionCompra/estadistica/diaria` | Estadísticas diarias de transacciones.                                                                                                                                                                   |
| `wompi.receipts`     | `/TransaccionCompra/{id}/comprobante`   | Comprobante de una transacción.                                                                                                                                                                          |
| `wompi.regions`      | `/api/Regiones`                         | Regiones ISO (departamentos y municipios) para direcciones.                                                                                                                                              |

Además, la instancia expone `wompi.authManager` (gestión de tokens OAuth2) y `wompi.httpClient` (cliente HTTP de bajo nivel).

---

## Utilidades de Dinero

### `toCents(amountInDollars: number): number`

Convierte un valor flotante en dólares a un entero en centavos, redondeando matemáticamente para evitar imprecisiones de IEEE 754.

```typescript
toCents(12.99); // 1299
```

### `toDecimal(cents: number): number`

Convierte centavos enteros a valor decimal con dos decimales de precisión.

```typescript
toDecimal(1299); // 12.99
```

### `formatMoney(cents: number, currency?: string, locale?: string): string`

Formatea centavos como moneda localizada (`USD` y `es-SV` por defecto).

```typescript
formatMoney(1299); // "$12.99"
```

---

## Manejo de Errores

Todas las operaciones lanzan `WompiError`, con `code`, `statusCode`, `retriable` y `messageLocalized`:

```typescript
import { WompiClient, WompiError } from "@wompikit/core";

try {
  await wompi.paymentLinks.get("enl_inexistente");
} catch (err) {
  if (err instanceof WompiError) {
    console.error(err.code, err.statusCode, err.retriable, err.messageLocalized);
  }
}
```

Códigos disponibles: `WOMPIKIT_CONFIG_INVALID`, `WOMPIKIT_AUTH_FAILED`, `WOMPIKIT_NETWORK_ERROR`, `WOMPIKIT_RATE_LIMITED`, `WOMPIKIT_BAD_REQUEST`, `WOMPIKIT_SERVER_ERROR`, `WOMPIKIT_VALIDATION_ERROR`, `WOMPIKIT_WEBHOOK_INVALID`, `WOMPIKIT_IDEMPOTENCY_CONFLICT`, `WOMPIKIT_NOT_SUPPORTED` y `WOMPIKIT_UNKNOWN`.
