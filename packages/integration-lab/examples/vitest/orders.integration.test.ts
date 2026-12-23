import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { WompiClient } from "@wompikit/core";
import { startTestLab, verifyLabWebhook } from "@wompikit/integration-lab";
import { afterAll, beforeAll, expect, it } from "vitest";

/**
 * Example integration test: a simulated order is approved once, and the
 * duplicate webhook delivered by the lab is processed only once.
 *
 * Run from packages/integration-lab: pnpm test
 */

interface Receiver {
  url: string;
  close(): Promise<void>;
}

function startReceiver(onEvent: (event: Record<string, unknown>) => void): Promise<Receiver> {
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const signature = String(req.headers.wompi_hash ?? "");
      try {
        const event = verifyLabWebhook({
          payload: raw,
          signature,
          tolerance: 0,
        }) as unknown as Record<string, unknown>;
        onEvent(event);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ received: true }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ received: false }));
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as AddressInfo).port;
      resolve({
        url: `http://127.0.0.1:${port}/webhook`,
        close: () =>
          new Promise<void>((done, fail) => {
            server.close((err) => (err ? fail(err) : done()));
            server.closeAllConnections?.();
          }),
      });
    });
  });
}

let lab: Awaited<ReturnType<typeof startTestLab>>;
let client: WompiClient;
let receiver: Receiver;

beforeAll(async () => {
  lab = await startTestLab({ seed: 42 });
  client = new WompiClient({
    clientId: "demo_client_id",
    clientSecret: "demo_secret",
    region: "sv",
    apiBaseUrl: lab.restUrl,
    authBaseUrl: lab.authUrl,
  });
  receiver = await startReceiver((event) => {
    const id = String(event.IdTransaccion ?? "");
    if (!id) return;
    processed.add(id);
    orders.set(
      "ORD-LAB-0001",
      event.ResultadoTransaccion === "ExitosaAprobada" ? "approved" : "other"
    );
  });
});

afterAll(async () => {
  await receiver.close();
  await lab.close();
});

const processed = new Set<string>();
const orders = new Map<string, string>();

it("approves the order and processes the duplicated webhook only once", async () => {
  lab.reset({ seed: 42 });
  processed.clear();
  orders.clear();
  lab.setScenario("duplicate_webhook");

  const transaction = await client.transactions.create({
    monto: 2.5,
    emailCliente: "buyer@example.invalid",
    nombreCliente: "Buyer Example",
    idExterno: "ORD-LAB-0001",
    configuracion: { urlWebhook: receiver.url },
  });

  await lab.waitForWebhooks({ count: 2 });

  expect(lab.getWebhooks()).toHaveLength(2);
  expect(lab.getWebhooks().every((delivery) => delivery.status === "delivered")).toBe(true);

  const detail = await client.transactions.get(transaction.idTransaccion ?? "");
  expect(detail.resultadoTransaccion).toBe("ExitosaAprobada");
  expect(detail.esAprobada).toBe(true);
  expect(detail.monto).toBe(2.5);

  // The receiver got two identical signed events, but the application processed one.
  expect(processed.size).toBe(1);
  expect(orders.get("ORD-LAB-0001")).toBe("approved");
});
