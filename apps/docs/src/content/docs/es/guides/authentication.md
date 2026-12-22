---

title: Autenticación OAuth2
description: Cómo funciona la autenticación con Wompi SV y la gestión de tokens en WompiKit.
---

Wompi El Salvador utiliza el flujo **OAuth2 Client Credentials Grant** para autenticar las peticiones a su API.

## Obtención de Credenciales

1. Inicia sesión en el [panel de Wompi El Salvador](https://panel.wompi.sv).
2. Abre el detalle del negocio (aplicativo) que vas a integrar.
3. Copia el **APP ID** (tu `clientId`) y el **API Secret** (tu `clientSecret`).

:::note
El API Secret es también la llave para validar los webhooks (`wompi_hash`). No lo expongas en el cliente ni lo subas al repositorio.
:::

---

## Configuración del Cliente

`WompiClient` solicita, almacena en caché y renueva automáticamente los tokens antes de que expiren.

```typescript
import { WompiClient } from "@wompikit/core";

export const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv", // "sv" apunta al endpoint oficial de El Salvador
});
```

### Opciones de Configuración

| Propiedad                              | Tipo                   | Descripción                                                                                                                                                                                                                                  | Por Defecto                     |
| -------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `clientId`                             | `string`               | APP ID del aplicativo de Wompi.                                                                                                                                                                                                              | Requerido                       |
| `clientSecret`                         | `string`               | API Secret asociado al aplicativo.                                                                                                                                                                                                           | Requerido                       |
| `region`                               | `'sv' \| 'gt' \| 'pa'` | Región a la que se conectará el cliente. **Solo `sv` es alcanzable**: los hosts OAuth de Guatemala y Panamá no resuelven en DNS, así que `gt`/`pa` lanzan `WOMPIKIT_CONFIG_INVALID` salvo que sobrescribas ambos endpoints.                  | `'sv'`                          |
| `audience`                             | `string`               | Audiencia OAuth2 solicitada al servidor de identidad.                                                                                                                                                                                        | `'wompi_api'`                   |
| `baseUrl`                              | `string`               | Sobrescribe la URL base del API **y** la del servidor de identidad (compatibilidad). Como también reemplaza el servidor OAuth, apuntarlo a un proxy del API rompe el token: si solo cambias un endpoint, usa `apiBaseUrl` y/o `authBaseUrl`. | —                               |
| `apiBaseUrl`                           | `string`               | Sobrescribe solo la URL base del API; el token sigue pidiéndose al host de la región. Tiene prioridad sobre `baseUrl`.                                                                                                                       | —                               |
| `authBaseUrl`                          | `string`               | Sobrescribe solo la URL del servidor de identidad. Tiene prioridad sobre `baseUrl`.                                                                                                                                                          | —                               |
| `timeoutMs`                            | `number`               | Tiempo límite en milisegundos por petición HTTP.                                                                                                                                                                                             | `60000`                         |
| `retry`                                | `Partial<RetryConfig>` | Configuración de reintentos: `maxAttempts`, `baseMs`, `maxMs`, `retryableStatusCodes`.                                                                                                                                                       | `maxAttempts: 3`, `baseMs: 500` |
| `fetch`                                | `typeof fetch`         | Implementación de `fetch` personalizada.                                                                                                                                                                                                     | `globalThis.fetch`              |
| `onRequest` / `onResponse` / `onError` | funciones              | Hooks de observabilidad para cada petición, respuesta o error.                                                                                                                                                                               | —                               |

---

## Renovación Proactiva de Tokens

El token se obtiene en `POST https://id.wompi.sv/connect/token` con `grant_type=client_credentials` y la audiencia `wompi_api`. Su vigencia típica es de **3600 segundos (1 hora)**.

`WompiClient` renueva el token automáticamente **60 segundos antes** de su vencimiento y, si una petición recibe `401 Unauthorized`, invalida el token y la reintenta una vez. Además, un mutex _single-flight_ garantiza que cien llamadas concurrentes compartan una sola renovación.

```typescript
// Si necesitas forzar la renovación manual (por ejemplo, tras rotar credenciales):
wompi.authManager.invalidateToken();
```
