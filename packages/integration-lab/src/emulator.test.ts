import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WompiClient, WompiError } from "@wompikit/core";
import { verifyWebhookSignature, WebhookError } from "@wompikit/webhooks";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LAB_DEMO_CLIENT_ID, LAB_DEMO_CLIENT_SECRET, type LabConfig } from "./emulator.js";
import { startTestLab, type TestLab, verifyLabWebhook } from "./testkit.js";

interface ReceivedWebhook {
  raw: string;
  signature: string;
  synthetic: boolean;
}

interface Receiver {
  url: string;
  received: ReceivedWebhook[];
  close(): Promise<void>;
}

async function startReceiver(status = 200): Promise<Receiver> {
  const received: ReceivedWebhook[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      received.push({
        raw,
        signature: String(req.headers.wompi_hash ?? ""),
        synthetic: req.headers["x-lab-synthetic-event"] === "true",
      });
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: status < 400 }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}/hook`,
    received,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
        server.closeAllConnections?.();
      }),
  };
}

let lab: TestLab;
let receiver: Receiver;

beforeAll(async () => {
  lab = await startTestLab({ seed: 42 });
  receiver = await startReceiver();
});

afterAll(async () => {
  await receiver.close();
  await lab.close();
});

beforeEach(() => {
  lab.reset({ seed: 42 });
  receiver.received.length = 0;
});

function makeClient(extra: Partial<LabConfig> = {}, timeoutMs?: number): WompiClient {
  return new WompiClient({
    clientId: extra.clientId ?? LAB_DEMO_CLIENT_ID,
    clientSecret: extra.clientSecret ?? LAB_DEMO_CLIENT_SECRET,
    region: "sv",
    apiBaseUrl: lab.restUrl,
    authBaseUrl: lab.authUrl,
    timeoutMs,
    retry: { maxAttempts: 1 },
  });
}

async function getToken(): Promise<string> {
  const response = await fetch(`${lab.authUrl}/connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: LAB_DEMO_CLIENT_ID,
      client_secret: LAB_DEMO_CLIENT_SECRET,
    }).toString(),
  });
  const data = (await response.json()) as { access_token: string };
  return data.access_token;
}

async function apiPost(path: string, body: unknown, token?: string): Promise<Response> {
  const bearer = token ?? (await getToken());
  return fetch(`${lab.restUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify(body),
  });
}

describe("Integration Lab — startup and configuration", () => {
  it("starts on loopback with health, contract version and simulation flags", async () => {
    expect(lab.restUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(lab.authUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(lab.restUrl).not.toBe(lab.authUrl);

    const response = await fetch(`${lab.restUrl}/_lab/health`);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-lab-simulation")).toBe("true");
    const health = (await response.json()) as Record<string, unknown>;
    expect(health.status).toBe("ok");
    expect(health.provider).toBe("wompi-sv");
    expect(health.simulation).toBe(true);
    expect(typeof health.contractVersion).toBe("string");
  });

  it("refuses to bind to a non-loopback host without an admin token", async () => {
    await expect(startTestLab({ host: "0.0.0.0" })).rejects.toThrow(/loopback/i);
  });

  it("allows loopback browser origins via CORS and rejects foreign origins", async () => {
    const allowed = await fetch(`${lab.restUrl}/_lab/health`, {
      headers: { Origin: "http://127.0.0.1:3001" },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://127.0.0.1:3001");
    expect(allowed.headers.get("vary")).toBe("Origin");

    const preflight = await fetch(`${lab.restUrl}/_lab/scenario`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "content-type, x-lab-admin-token",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect(preflight.headers.get("access-control-allow-headers")).toContain("x-lab-admin-token");

    const foreign = await fetch(`${lab.restUrl}/_lab/health`, {
      headers: { Origin: "https://evil.example" },
    });
    expect(foreign.status).toBe(200);
    expect(foreign.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("AT-01: works fully offline with the local OAuth and REST listeners", async () => {
    const tokenResponse = await fetch(`${lab.authUrl}/connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: LAB_DEMO_CLIENT_ID,
        client_secret: LAB_DEMO_CLIENT_SECRET,
        audience: "wompi_api",
      }).toString(),
    });
    expect(tokenResponse.status).toBe(200);
    const tokenBody = (await tokenResponse.json()) as Record<string, unknown>;
    expect(String(tokenBody.access_token)).toMatch(/^lab_tok_/);
    expect(tokenBody.token_type).toBe("Bearer");
    expect(tokenBody.expires_in).toBe(3600);

    const client = makeClient();
    const link = await client.paymentLinks.create({
      nombreProducto: "Producto offline",
      monto: 2.5,
    });
    expect(typeof link.idEnlace).toBe("number");
  });

  it("AT-02: accepts demo credentials and rejects wrong credentials", async () => {
    const ok = await fetch(`${lab.authUrl}/connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: LAB_DEMO_CLIENT_ID,
        client_secret: LAB_DEMO_CLIENT_SECRET,
      }).toString(),
    });
    expect(ok.status).toBe(200);

    const badGrant = await fetch(`${lab.authUrl}/connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "password",
        client_id: LAB_DEMO_CLIENT_ID,
        client_secret: LAB_DEMO_CLIENT_SECRET,
      }).toString(),
    });
    expect(badGrant.status).toBe(400);
    expect(((await badGrant.json()) as { error: string }).error).toBe("unsupported_grant_type");
  });

  it("AT-12: rejects real-looking credentials explicitly and never forwards them", async () => {
    const response = await fetch(`${lab.authUrl}/connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "real_client_from_panel",
        client_secret: "real_api_secret_from_panel",
      }).toString(),
    });
    expect(response.status).toBe(401);
    const body = (await response.json()) as { error: string; error_description: string };
    expect(body.error).toBe("invalid_client");
    expect(body.error_description).toMatch(/demo_client_id/);
    expect(body.error_description).toMatch(/never forwarded/i);

    const client = new WompiClient({
      clientId: "real_client_from_panel",
      clientSecret: "real_api_secret_from_panel",
      region: "sv",
      apiBaseUrl: lab.restUrl,
      authBaseUrl: lab.authUrl,
    });
    const error = await client.paymentLinks
      .create({ nombreProducto: "No debe crearse", monto: 1 })
      .catch((err: unknown) => err);
    expect(error).toBeInstanceOf(WompiError);
    expect((error as WompiError).code).toBe("WOMPIKIT_AUTH_FAILED");
  });
});

describe("Integration Lab — OAuth scenarios", () => {
  it("AT-07: auth_401 fails the token request with the expected SDK error", async () => {
    lab.setScenario("auth_401");
    const client = makeClient();
    const error = await client.paymentLinks
      .create({ nombreProducto: "Fallo de auth", monto: 1 })
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(WompiError);
    expect((error as WompiError).code).toBe("WOMPIKIT_AUTH_FAILED");
    expect((error as WompiError).statusCode).toBe(401);
    expect(lab.getStateSnapshot().scenario).toBeNull();

    const tokenRequests = lab.getRequests().filter((record) => record.path === "/connect/token");
    expect(tokenRequests.some((record) => record.status === 401)).toBe(true);
  });

  it("simulates token expiration and lets the SDK refresh transparently", async () => {
    lab.setScenario({
      scenario: "approved",
      when: { method: "POST", path: "/connect/token" },
      params: { expiresIn: 1 },
    });
    const client = makeClient();
    const link = await client.paymentLinks.create({
      nombreProducto: "Token corto",
      monto: 1,
    });
    expect(link.idEnlace).toBeGreaterThan(0);

    lab.advanceClock(2000);

    const fetched = await client.paymentLinks.get(String(link.idEnlace));
    expect(fetched.idEnlace).toBe(link.idEnlace);
    const tokenRequests = lab.getRequests().filter((record) => record.path === "/connect/token");
    expect(tokenRequests.length).toBeGreaterThanOrEqual(2);
  });

  it("rejects REST calls without a valid bearer token", async () => {
    const response = await fetch(`${lab.restUrl}/EnlacePago/123`);
    expect(response.status).toBe(401);
  });
});

describe("Integration Lab — payment links", () => {
  it("AT-03 and AT-09: creates and retrieves a payment link with USD amount 2.50", async () => {
    const client = makeClient();
    const created = await client.paymentLinks.create({
      nombreProducto: "Café de prueba",
      monto: 2.5,
      identificadorEnlaceComercio: "pedido-001",
    });

    expect(typeof created.idEnlace).toBe("number");
    expect(created.estaProductivo).toBe(false);
    expect(created.urlEnlace).toBe(`${lab.restUrl}/_lab/checkout/${created.idEnlace}`);

    const fetched = await client.paymentLinks.get(String(created.idEnlace));
    expect(fetched.idEnlace).toBe(created.idEnlace);
    expect(fetched.monto).toBe(2.5);
    expect(fetched.nombreProducto).toBe("Café de prueba");
    expect(fetched.nombreEnlace).toBe("pedido-001");
    expect(fetched.usable).toBe(true);
    expect(fetched.estaProductivo).toBe(false);
    expect(fetched.vigencia.fechaInicio).toBeTruthy();
  });

  it("supports open-amount links and lists them with filters", async () => {
    const client = makeClient();
    const open = await client.paymentLinks.create({ nombreProducto: "Monto abierto" });
    const fetched = await client.paymentLinks.get(String(open.idEnlace));
    expect(fetched.monto).toBeNull();
    expect(fetched.configuracion.esMontoEditable).toBe(true);

    const list = await client.paymentLinks.list({ ids: [open.idEnlace] });
    expect(list.totalDeElementos).toBe(1);
    expect(list.resultado?.[0]?.idEnlace).toBe(open.idEnlace);
  });

  it("returns 404 for unknown payment links and rejects >2 decimal amounts", async () => {
    const client = makeClient();
    const error = await client.paymentLinks.get("999999").catch((err: unknown) => err);
    expect(error).toBeInstanceOf(WompiError);
    expect((error as WompiError).statusCode).toBe(404);

    const response = await apiPost("/EnlacePago", {
      nombreProducto: "Monto inválido",
      monto: 2.555,
    });
    expect(response.status).toBe(400);
    expect(((await response.json()) as { message: string }).message).toMatch(/two decimal places/);
  });

  it("renders a clearly labelled simulated checkout page", async () => {
    const client = makeClient();
    const link = await client.paymentLinks.create({
      nombreProducto: "Producto <script>alert(1)</script>",
      monto: 2.5,
    });
    const response = await fetch(`${lab.restUrl}/_lab/checkout/${link.idEnlace}`);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("SIMULACIÓN — NO ES UN PAGO REAL");
    expect(html).toContain("2.50 USD");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("Simular pago aprobado");
    expect(html).toContain("Simular pago rechazado");
  });
});

describe("Integration Lab — transactions, checkout and webhooks", () => {
  it("AT-04: payment link -> simulated checkout -> signed webhook -> transaction query", async () => {
    const client = makeClient();
    const link = await client.paymentLinks.create({
      nombreProducto: "Curso de pruebas",
      monto: 2.5,
      configuracion: { urlWebhook: receiver.url },
    });

    const payResponse = await fetch(`${lab.restUrl}/_lab/checkout/${link.idEnlace}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ result: "approved" }),
    });
    expect(payResponse.status).toBe(200);
    const payBody = (await payResponse.json()) as {
      idTransaccion: string;
      estado: string;
      esAprobada: boolean;
      monto: number;
      idEnlace: number;
    };
    expect(payBody.estado).toBe("approved");
    expect(payBody.esAprobada).toBe(true);
    expect(payBody.monto).toBe(2.5);
    expect(payBody.idEnlace).toBe(link.idEnlace);

    const deliveries = await lab.waitForWebhooks({ count: 1 });
    expect(deliveries).toHaveLength(1);
    const delivery = deliveries[0];
    expect(delivery?.status).toBe("delivered");
    expect(delivery?.responseStatus).toBe(200);
    expect(delivery?.signatureValid).toBe(true);
    expect(delivery?.synthetic).toBe(false);
    expect(delivery?.transactionId).toBe(payBody.idTransaccion);

    expect(receiver.received).toHaveLength(1);
    const received = receiver.received[0];
    expect(received).toBeDefined();
    const event = verifyWebhookSignature({
      payload: received?.raw ?? "",
      signature: received?.signature ?? "",
      secret: lab.webhookSecret,
      tolerance: 0,
    });
    expect(event.ResultadoTransaccion).toBe("ExitosaAprobada");
    expect(event.Monto).toBe(2.5);
    expect(event.IdTransaccion).toBe(payBody.idTransaccion);
    expect(event.EsProductiva).toBe(false);
    expect(event.EnlacePago?.Id).toBe(link.idEnlace);
    expect(event.cliente.Email).toBe("cliente@lab.invalid");

    const transaction = await client.transactions.get(payBody.idTransaccion);
    expect(transaction.idTransaccion).toBe(payBody.idTransaccion);
    expect(transaction.resultadoTransaccion).toBe("ExitosaAprobada");
    expect(transaction.esAprobada).toBe(true);
    expect(transaction.esReal).toBe(false);
    expect(transaction.monto).toBe(2.5);

    const fetchedLink = await client.paymentLinks.get(String(link.idEnlace));
    expect(fetchedLink.cantidadPagosExitosos).toBe(1);
    expect(fetchedLink.transacciones).toHaveLength(1);
    expect(fetchedLink.transacciones?.[0]?.idTransaccion).toBe(payBody.idTransaccion);
  });

  it("AT-05: duplicate_webhook delivers the same event twice and dedupe keeps one payment", async () => {
    const client = makeClient();
    lab.setScenario("duplicate_webhook");

    const tx = await client.transactions.create({
      monto: 5,
      emailCliente: "cliente@example.invalid",
      nombreCliente: "Cliente Prueba",
      configuracion: { urlWebhook: receiver.url },
    });
    expect(tx.esAprobada).toBe(true);
    expect(tx.idTransaccion).toBeTruthy();

    const deliveries = await lab.waitForWebhooks({ count: 2 });
    expect(deliveries).toHaveLength(2);
    expect(deliveries.every((delivery) => delivery.status === "delivered")).toBe(true);
    expect(receiver.received).toHaveLength(2);
    expect(receiver.received[0]?.raw).toBe(receiver.received[1]?.raw);

    const processed = new Set<string>();
    for (const webhook of receiver.received) {
      const event = verifyWebhookSignature({
        payload: webhook.raw,
        signature: webhook.signature,
        secret: lab.webhookSecret,
        tolerance: 0,
      });
      expect(event.Monto).toBe(5);
      processed.add(event.IdTransaccion);
    }
    expect(processed.size).toBe(1);
  });

  it("AT-06: timeout_after_commit persists the transaction despite the client timeout", async () => {
    const client = makeClient({}, 50);
    lab.setScenario({
      scenario: "timeout_after_commit",
      params: { delayMs: 200 },
    });

    const error = await client.transactions
      .create({
        monto: 3,
        emailCliente: "timeout@example.invalid",
        nombreCliente: "Cliente Timeout",
      })
      .catch((err: unknown) => err);
    expect(error).toBeDefined();

    await new Promise((resolve) => setTimeout(resolve, 320));

    const transactions = lab.getTransactions();
    expect(transactions).toHaveLength(1);
    expect(transactions[0]?.state).toBe("approved");
    expect(transactions[0]?.amountCents).toBe(300);
    expect(transactions[0]?.customer.email).toBe("timeout@example.invalid");
  });

  it("timeout_before_commit fails without persisting any transaction", async () => {
    const client = makeClient({}, 40);
    lab.setScenario({
      scenario: "timeout_before_commit",
      params: { delayMs: 150 },
    });

    await expect(
      client.transactions.create({
        monto: 4,
        emailCliente: "timeout@example.invalid",
        nombreCliente: "Cliente Timeout",
      })
    ).rejects.toThrow();

    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(lab.getTransactions()).toHaveLength(0);
  });

  it("AT-08: invalid_signature produces a webhook rejected by the verifier", async () => {
    const client = makeClient();
    lab.setScenario("invalid_signature");

    await client.transactions.create({
      monto: 6,
      emailCliente: "firma@example.invalid",
      nombreCliente: "Cliente Firma",
      configuracion: { urlWebhook: receiver.url },
    });

    const deliveries = await lab.waitForWebhooks({ count: 1 });
    expect(deliveries[0]?.status).toBe("delivered");
    expect(deliveries[0]?.signatureValid).toBe(false);

    expect(receiver.received).toHaveLength(1);
    const webhook = receiver.received[0];
    expect(() =>
      verifyWebhookSignature({
        payload: webhook?.raw ?? "",
        signature: webhook?.signature ?? "",
        secret: lab.webhookSecret,
        tolerance: 0,
      })
    ).toThrow(WebhookError);

    // The same invalid signature is rejected by the test-kit helper as well.
    expect(() =>
      verifyLabWebhook({
        payload: webhook?.raw ?? "",
        signature: webhook?.signature ?? "",
        secret: lab.webhookSecret,
        tolerance: 0,
      })
    ).toThrow(WebhookError);

    // Tampering with a validly signed payload is rejected too.
    const validClient = makeClient();
    lab.setScenario("approved");
    await validClient.transactions.create({
      monto: 6,
      emailCliente: "firma@example.invalid",
      nombreCliente: "Cliente Firma",
      configuracion: { urlWebhook: receiver.url },
    });
    await lab.waitForWebhooks({ count: 2 });
    const validWebhook = receiver.received[1];
    expect(validWebhook).toBeDefined();
    const verified = verifyLabWebhook({
      payload: validWebhook?.raw ?? "",
      signature: validWebhook?.signature ?? "",
      secret: lab.webhookSecret,
      tolerance: 0,
    });
    expect(verified.ResultadoTransaccion).toBe("ExitosaAprobada");
    expect(() =>
      verifyLabWebhook({
        payload: `${validWebhook?.raw ?? ""} `,
        signature: validWebhook?.signature ?? "",
        secret: lab.webhookSecret,
        tolerance: 0,
      })
    ).toThrow(WebhookError);
  });

  it("AT-11: declined transactions do not emit approval webhooks; synthetic delivery is explicit", async () => {
    const client = makeClient();
    lab.setScenario("declined");

    const tx = await client.transactions.create({
      monto: 7,
      emailCliente: "declinada@example.invalid",
      nombreCliente: "Cliente Declinado",
      configuracion: { urlWebhook: receiver.url },
    });
    expect(tx.esAprobada).toBe(false);
    expect(tx.idTransaccion).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(lab.getWebhooks()).toHaveLength(0);
    expect(receiver.received).toHaveLength(0);

    const detail = await client.transactions.get(tx.idTransaccion ?? "");
    expect(detail.resultadoTransaccion).toBe("ExitosaDeclinada");
    expect(detail.esAprobada).toBe(false);

    const deliveries = await lab.deliverWebhook(tx.idTransaccion ?? "", {
      result: "ExitosaDeclinada",
    });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.status).toBe("delivered");
    expect(deliveries[0]?.synthetic).toBe(true);
    expect(receiver.received).toHaveLength(1);
    expect(receiver.received[0]?.synthetic).toBe(true);

    const event = verifyWebhookSignature({
      payload: receiver.received[0]?.raw ?? "",
      signature: receiver.received[0]?.signature ?? "",
      secret: lab.webhookSecret,
      tolerance: 0,
    });
    expect(event.ResultadoTransaccion).toBe("ExitosaDeclinada");
  });

  it("delayed_webhook stays pending until the configured delay elapses", async () => {
    const client = makeClient();
    lab.setScenario({ scenario: "delayed_webhook", params: { delayMs: 150 } });

    await client.transactions.create({
      monto: 8,
      emailCliente: "delay@example.invalid",
      nombreCliente: "Cliente Delay",
      configuracion: { urlWebhook: receiver.url },
    });

    const initial = lab.getWebhooks();
    expect(initial).toHaveLength(1);
    expect(initial[0]?.status).toBe("pending");

    const deliveries = await lab.waitForWebhooks({ count: 1 });
    expect(deliveries[0]?.status).toBe("delivered");
    expect(receiver.received).toHaveLength(1);
  });

  it("lost_webhook records a dropped delivery and sends nothing", async () => {
    const client = makeClient();
    lab.setScenario("lost_webhook");

    await client.transactions.create({
      monto: 7,
      emailCliente: "lost@example.invalid",
      nombreCliente: "Cliente Lost",
      configuracion: { urlWebhook: receiver.url },
    });

    const deliveries = lab.getWebhooks();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.status).toBe("dropped");
    expect(deliveries[0]?.attempts).toBe(0);
    expect(receiver.received).toHaveLength(0);
  });

  it("out_of_order_webhook delivers approval before a stale synthetic Pendiente event", async () => {
    const client = makeClient();
    lab.setScenario("out_of_order_webhook");

    await client.transactions.create({
      monto: 7.5,
      emailCliente: "order@example.invalid",
      nombreCliente: "Cliente Orden",
      configuracion: { urlWebhook: receiver.url },
    });

    const deliveries = await lab.waitForWebhooks({ count: 2 });
    expect(deliveries.map((delivery) => delivery.result)).toEqual(["ExitosaAprobada", "Pendiente"]);
    expect(deliveries[0]?.synthetic).toBe(false);
    expect(deliveries[1]?.synthetic).toBe(true);
    expect(receiver.received).toHaveLength(2);

    const first = verifyWebhookSignature({
      payload: receiver.received[0]?.raw ?? "",
      signature: receiver.received[0]?.signature ?? "",
      secret: lab.webhookSecret,
      tolerance: 0,
    });
    expect(first.ResultadoTransaccion).toBe("ExitosaAprobada");

    const second = verifyWebhookSignature({
      payload: receiver.received[1]?.raw ?? "",
      signature: receiver.received[1]?.signature ?? "",
      secret: lab.webhookSecret,
      tolerance: 0,
    });
    expect(second.ResultadoTransaccion).toBe("Pendiente");
  });

  it("blocks webhook destinations outside loopback/allowlist (SSRF guard)", async () => {
    const client = makeClient();
    await client.transactions.create({
      monto: 9,
      emailCliente: "ssrf@example.invalid",
      nombreCliente: "Cliente SSRF",
      configuracion: { urlWebhook: "http://example.com/hook" },
    });

    const deliveries = await lab.waitForWebhooks({ count: 1 });
    expect(deliveries[0]?.status).toBe("blocked");
    expect(deliveries[0]?.error).toMatch(/not allowed/i);
    expect(deliveries[0]?.attempts).toBe(0);
  });
});

describe("Integration Lab — scenarios, state machine and admin API", () => {
  it("applies validation_400, provider_500 and rate_limit_429 to matching requests", async () => {
    const client = makeClient();

    lab.setScenario("validation_400");
    const validationError = await client.transactions
      .create({ monto: 1, emailCliente: "a@example.invalid", nombreCliente: "A" })
      .catch((err: unknown) => err);
    expect(validationError).toBeInstanceOf(WompiError);
    expect((validationError as WompiError).statusCode).toBe(400);

    lab.setScenario("provider_500");
    const serverError = await client.transactions
      .create({ monto: 1, emailCliente: "b@example.invalid", nombreCliente: "B" })
      .catch((err: unknown) => err);
    expect(serverError).toBeInstanceOf(WompiError);
    expect((serverError as WompiError).statusCode).toBe(500);

    lab.setScenario({ scenario: "rate_limit_429", params: { retryAfterSeconds: 2 } });
    const response = await apiPost("/TransaccionCompra", {
      monto: 1,
      emailCliente: "c@example.invalid",
      nombreCliente: "C",
    });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("2");
  });

  it("validates legal state transitions and reports 409/404 on invalid ones", async () => {
    const seeded = lab.seedTransactions({ count: 1, amount: 3, result: "pending" });
    const pending = seeded[0];
    expect(pending?.state).toBe("pending");

    const approveResponse = await fetch(`${lab.restUrl}/_lab/transactions/${pending?.id}/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "approved" }),
    });
    expect(approveResponse.status).toBe(200);
    const approved = (await approveResponse.json()) as {
      transaction: { state: string; history: Array<{ to: string }>; codigoAutorizacion: string };
    };
    expect(approved.transaction.state).toBe("approved");
    expect(approved.transaction.codigoAutorizacion).toMatch(/^AUTH-/);
    expect(approved.transaction.history.map((item) => item.to)).toEqual([
      "created",
      "pending",
      "approved",
    ]);

    const illegal = await fetch(`${lab.restUrl}/_lab/transactions/${pending?.id}/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "declined" }),
    });
    expect(illegal.status).toBe(409);

    const missing = await fetch(`${lab.restUrl}/_lab/transactions/LAB-TX-MISSING/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "approved" }),
    });
    expect(missing.status).toBe(404);
  });

  it("advances the virtual clock and expires pending transactions", async () => {
    const seeded = lab.seedTransactions({ count: 1, amount: 4, result: "pending" });
    const txId = seeded[0]?.id ?? "";
    const before = (await (await fetch(`${lab.restUrl}/_lab/state`)).json()) as {
      clock: string;
      seed: number;
    };

    const response = await fetch(`${lab.restUrl}/_lab/clock/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ms: 16 * 60 * 1000 }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { clock: string; expired: string[] };
    expect(body.expired).toContain(txId);
    expect(Date.parse(body.clock)).toBeGreaterThan(Date.parse(before.clock));
    expect(lab.findTransaction(txId)?.state).toBe("expired");
  });

  it("seeds synthetic transactions for inspection", async () => {
    const response = await fetch(`${lab.restUrl}/_lab/seed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count: 2, amount: 12.5, result: "approved" }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      transactions: Array<{ state: string; syntheticSeed: boolean; monto: number }>;
    };
    expect(body.transactions).toHaveLength(2);
    expect(body.transactions.every((tx) => tx.syntheticSeed)).toBe(true);
    expect(body.transactions.every((tx) => tx.state === "approved")).toBe(true);
    expect(body.transactions[0]?.monto).toBe(12.5);
  });

  it("redacts card data and secrets from request logs", async () => {
    const token = await getToken();
    const response = await apiPost(
      "/TransaccionCompra",
      {
        monto: 2.5,
        emailCliente: "redaction@example.invalid",
        nombreCliente: "Cliente Redacción",
        tarjetaCreditoDebido: {
          numeroTarjeta: "4111111111111111",
          cvv: "123",
          mesVencimiento: 12,
          anioVencimiento: 2030,
        },
      },
      token
    );
    expect(response.status).toBe(200);

    const logsResponse = await fetch(`${lab.restUrl}/_lab/requests?limit=50`);
    const logs = (await logsResponse.json()) as {
      requests: Array<{ path: string; body: unknown }>;
    };
    const serialized = JSON.stringify(logs.requests);
    expect(serialized).not.toContain("4111111111111111");
    expect(serialized).not.toContain("demo_secret");

    const txLog = logs.requests.find((record) => record.path === "/TransaccionCompra");
    const txBody = txLog?.body as Record<string, unknown> | undefined;
    expect(txBody?.tarjetaCreditoDebido).toBe("[REDACTED]");

    const stored = JSON.stringify(lab.getTransactions());
    expect(stored).not.toContain("4111111111111111");
    expect(stored).not.toContain("123");
  });

  it("AT-10: same seed and reset produce reproducible IDs and timestamps", async () => {
    const firstClient = makeClient();
    const firstLink = await firstClient.paymentLinks.create({
      nombreProducto: "Reproducible",
      monto: 2.5,
    });
    const firstDetails = await firstClient.paymentLinks.get(String(firstLink.idEnlace));
    const firstTx = await firstClient.transactions.create({
      monto: 2.5,
      emailCliente: "repro@example.invalid",
      nombreCliente: "Repro",
    });

    lab.reset({ seed: 42 });
    const secondClient = makeClient();
    const secondLink = await secondClient.paymentLinks.create({
      nombreProducto: "Reproducible",
      monto: 2.5,
    });
    const secondDetails = await secondClient.paymentLinks.get(String(secondLink.idEnlace));
    const secondTx = await secondClient.transactions.create({
      monto: 2.5,
      emailCliente: "repro@example.invalid",
      nombreCliente: "Repro",
    });

    expect(secondLink.idEnlace).toBe(firstLink.idEnlace);
    expect(secondDetails.vigencia.fechaInicio).toBe(firstDetails.vigencia.fechaInicio);
    expect(secondTx.idTransaccion).toBe(firstTx.idTransaccion);
  });

  it("requires the admin token on /_lab/* when configured, except health and checkout", async () => {
    const secure = await startTestLab({ adminToken: "lab-admin-secret" });
    try {
      const health = await fetch(`${secure.restUrl}/_lab/health`);
      expect(health.status).toBe(200);

      const denied = await fetch(`${secure.restUrl}/_lab/state`);
      expect(denied.status).toBe(401);

      const allowed = await fetch(`${secure.restUrl}/_lab/state`, {
        headers: { "x-lab-admin-token": "lab-admin-secret" },
      });
      expect(allowed.status).toBe(200);
    } finally {
      await secure.close();
    }
  });

  it("persists state to SQLite when store=sqlite", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wompikit-lab-"));
    const dbPath = join(dir, "lab.sqlite");
    try {
      const first = await startTestLab({ store: "sqlite", dbPath, seed: 7 });
      let linkId: number;
      try {
        const client = new WompiClient({
          clientId: LAB_DEMO_CLIENT_ID,
          clientSecret: LAB_DEMO_CLIENT_SECRET,
          region: "sv",
          apiBaseUrl: first.restUrl,
          authBaseUrl: first.authUrl,
        });
        const link = await client.paymentLinks.create({
          nombreProducto: "Persistente",
          monto: 11.25,
        });
        linkId = link.idEnlace;
      } finally {
        await first.close();
      }

      const second = await startTestLab({ store: "sqlite", dbPath, seed: 7 });
      try {
        const client = new WompiClient({
          clientId: LAB_DEMO_CLIENT_ID,
          clientSecret: LAB_DEMO_CLIENT_SECRET,
          region: "sv",
          apiBaseUrl: second.restUrl,
          authBaseUrl: second.authUrl,
        });
        const fetched = await client.paymentLinks.get(String(linkId));
        expect(fetched.idEnlace).toBe(linkId);
        expect(fetched.monto).toBe(11.25);
        expect(fetched.nombreProducto).toBe("Persistente");
      } finally {
        await second.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
