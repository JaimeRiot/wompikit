// Generic HTTP client example (no SDK). Start the lab first:
//   node packages/integration-lab/dist/cli.js start
// Then run:
//   node packages/integration-lab/examples/node-http/smoke.mjs

const restUrl = process.env.LAB_REST_URL ?? "http://127.0.0.1:4010";
const authUrl = process.env.LAB_AUTH_URL ?? "http://127.0.0.1:4011";

async function main() {
  const tokenResponse = await fetch(`${authUrl}/connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.LAB_CLIENT_ID ?? "demo_client_id",
      client_secret: process.env.LAB_CLIENT_SECRET ?? "demo_secret",
    }),
  });
  if (!tokenResponse.ok) throw new Error(`OAuth failed: HTTP ${tokenResponse.status}`);
  const { access_token: token } = await tokenResponse.json();

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };

  const created = await fetch(`${restUrl}/EnlacePago`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      nombreProducto: "Producto de ejemplo",
      monto: 2.5,
      identificadorEnlaceComercio: "ORD-LAB-0001",
    }),
  }).then((response) => response.json());

  const fetched = await fetch(`${restUrl}/EnlacePago/${created.idEnlace}`, { headers }).then(
    (response) => response.json()
  );

  const transaction = await fetch(`${restUrl}/TransaccionCompra`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      monto: 2.5,
      emailCliente: "buyer@example.invalid",
      nombreCliente: "Buyer Example",
      idExterno: "ORD-LAB-0001",
    }),
  }).then((response) => response.json());

  console.log(
    JSON.stringify(
      {
        simulation: true,
        linkId: fetched.idEnlace,
        amountUsd: fetched.monto,
        checkoutUrl: created.urlEnlace,
        transactionId: transaction.idTransaccion,
        approved: transaction.esAprobada,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
