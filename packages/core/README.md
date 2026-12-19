# @wompikit/core

Production-grade TypeScript SDK for the Wompi Central America REST API (El Salvador, Guatemala, Panamá).

## Features

- ⚡ **Strict TypeScript**: 100% typed with `@wompikit/types`.
- 🔒 **Single-Flight OAuth2 Mutex**: Eliminates thundering herd token requests under concurrent load.
- 🔁 **Automatic Exponential Backoff**: Safe retries for network glitches and 5xx errors (500ms, 1500ms, 4500ms).
- 🛡️ **Built-in Idempotency**: Automatic `Idempotency-Key` headers on write operations.
- 💰 **Float Precision Protection**: Safe currency utilities for cents and decimals.
- 🌐 **Region-Aware**: Native support for El Salvador (`sv`), Guatemala (`gt`), and Panama (`pa`).
- 🔎 **Zod Pre-validation**: Catches invalid payloads before network round-trips.

## Installation

```bash
pnpm add @wompikit/core
# or
npm install @wompikit/core
```

## Quick Start

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv", // default
});

// Create a payment link
const link = await wompi.paymentLinks.create({
  nombreProducto: "Curso de TypeScript Avanzado",
  monto: 49.0, // USD
  infoProducto: { descripcionProducto: "Acceso ilimitado de por vida" },
  configuracion: { urlRedirect: "https://mitienda.com/gracias" },
});

console.log("Enlace creado:", link.urlEnlace);
```

## License

MIT
