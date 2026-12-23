// WompiKit client example. Build the monorepo and start the lab first:
//   pnpm build && node packages/integration-lab/dist/cli.js start
// Then run:
//   node packages/integration-lab/examples/wompikit/smoke.mjs

import { WompiClient } from "@wompikit/core";

const client = new WompiClient({
  clientId: process.env.LAB_CLIENT_ID ?? "demo_client_id",
  clientSecret: process.env.LAB_CLIENT_SECRET ?? "demo_secret",
  region: "sv",
  apiBaseUrl: process.env.LAB_REST_URL ?? "http://127.0.0.1:4010",
  authBaseUrl: process.env.LAB_AUTH_URL ?? "http://127.0.0.1:4011",
});

const link = await client.paymentLinks.create({
  nombreProducto: "Producto de ejemplo",
  monto: 2.5,
  identificadorEnlaceComercio: "ORD-LAB-0001",
});

const transaction = await client.transactions.create({
  monto: 2.5,
  emailCliente: "buyer@example.invalid",
  nombreCliente: "Buyer Example",
  idExterno: "ORD-LAB-0001",
});

const detail = await client.transactions.get(transaction.idTransaccion ?? "");

console.log(
  JSON.stringify(
    {
      simulation: true,
      linkId: link.idEnlace,
      checkoutUrl: link.urlEnlace,
      transactionId: detail.idTransaccion,
      resultado: detail.resultadoTransaccion,
      amountUsd: detail.monto,
    },
    null,
    2
  )
);
