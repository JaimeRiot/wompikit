---

title: OAuth2 Authentication
description: How OAuth2 authentication and automated token lifecycle work in WompiKit.
---

Wompi El Salvador uses the **OAuth2 Client Credentials Grant** flow to authenticate API requests.

## Getting Your Credentials

1. Log in to the [Wompi El Salvador panel](https://panel.wompi.sv).
2. Open the business (application) you are integrating.
3. Copy the **APP ID** (your `clientId`) and the **API Secret** (your `clientSecret`).

:::note
The API Secret is also the key used to validate webhooks (`wompi_hash`). Never expose it on the client or commit it to your repository.
:::

---

## Initializing WompiClient

`WompiClient` requests, caches, and proactively renews tokens before they expire.

```typescript
import { WompiClient } from "@wompikit/core";

export const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv", // "sv" targets the official El Salvador endpoint
});
```

### Configuration Options

| Property                               | Type                   | Description                                                                                                                                                                                                                             | Default                         |
| -------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `clientId`                             | `string`               | Wompi application APP ID.                                                                                                                                                                                                               | Required                        |
| `clientSecret`                         | `string`               | API Secret associated with the application.                                                                                                                                                                                             | Required                        |
| `region`                               | `'sv' \| 'gt' \| 'pa'` | Region the client connects to. **Only `sv` is reachable**: the Guatemalan and Panamanian OAuth hosts do not resolve in DNS, so `gt`/`pa` throw `WOMPIKIT_CONFIG_INVALID` unless you override both endpoints.                            | `'sv'`                          |
| `audience`                             | `string`               | OAuth2 audience requested from the identity server.                                                                                                                                                                                     | `'wompi_api'`                   |
| `baseUrl`                              | `string`               | Override the API base URL **and** the identity server URL (legacy). Because it also replaces the OAuth server, pointing it at an API proxy breaks token requests: use `apiBaseUrl` and/or `authBaseUrl` when only one endpoint changes. | —                               |
| `apiBaseUrl`                           | `string`               | Override only the API base URL; tokens are still requested from the region's host. Takes precedence over `baseUrl`.                                                                                                                     | —                               |
| `authBaseUrl`                          | `string`               | Override only the identity server URL. Takes precedence over `baseUrl`.                                                                                                                                                                 | —                               |
| `timeoutMs`                            | `number`               | Request timeout limit in milliseconds.                                                                                                                                                                                                  | `60000`                         |
| `retry`                                | `Partial<RetryConfig>` | Retry settings: `maxAttempts`, `baseMs`, `maxMs`, `retryableStatusCodes`.                                                                                                                                                               | `maxAttempts: 3`, `baseMs: 500` |
| `fetch`                                | `typeof fetch`         | Custom `fetch` implementation.                                                                                                                                                                                                          | `globalThis.fetch`              |
| `onRequest` / `onResponse` / `onError` | functions              | Observability hooks for each request, response, or error.                                                                                                                                                                               | —                               |

---

## Proactive Token Renewal

The token is obtained from `POST https://id.wompi.sv/connect/token` with `grant_type=client_credentials` and the `wompi_api` audience. It typically lasts **3600 seconds (1 hour)**.

`WompiClient` renews the token automatically **60 seconds before** expiry and, if a request receives `401 Unauthorized`, invalidates the token and retries once. A single-flight mutex guarantees that a hundred concurrent calls share a single renewal.

```typescript
// If you need to force a renewal manually (e.g., after rotating credentials):
wompi.authManager.invalidateToken();
```
