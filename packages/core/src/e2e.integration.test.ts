/**
 * E2E smoke test against the REAL Wompi SV API (https://api.wompi.sv).
 *
 * Skipped unless `WOMPI_E2E` is set, so the regular `pnpm test` suite never
 * touches the network:
 *
 *   WOMPI_E2E=1 pnpm --filter @wompikit/core test
 *
 * Credentials are read from `apps/playground/.env.local` (git-ignored).
 *
 * SAFETY: this suite only creates transactions when `business.get()` reports
 * `estaProductivo === false` (development mode). If the business is in
 * production mode the suite aborts before creating anything. Amounts are
 * deliberately tiny (USD 1.50 — the Wompi SV API works in dollars, not cents).
 * Secrets and full card numbers are never logged: only first 4 chars + "…".
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { CardTokenOutput, PagedResult, WompiRegion } from "@wompikit/types";
import { beforeAll, describe, expect, it } from "vitest";
import { WompiClient } from "./client.js";
import { WompiError } from "./errors.js";
import { getRegionEndpoints } from "./regions.js";

const TEST_PAN = "4111111111111111";
const TEST_AMOUNT = 1.5;
// POST /Tokenizacion takes ~31s against the real API. The SDK default is now
// 60s, but this smoke test keeps extra headroom (and never retries a POST).
const CLIENT_TIMEOUT_MS = 90_000;
const STEP_TIMEOUT_MS = 120_000;

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const ENV_FILE = resolve(REPO_ROOT, "apps/playground/.env.local");

function parseEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) {
    return {};
  }
  const parsed: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    parsed[key] = value;
  }
  return parsed;
}

const fileEnv = process.env.WOMPI_E2E ? parseEnvFile(ENV_FILE) : {};

function env(name: string): string | undefined {
  const fromProcess = process.env[name];
  if (fromProcess !== undefined && fromProcess.length > 0) {
    return fromProcess;
  }
  return fileEnv[name];
}

function log(step: string, message: string): void {
  console.log(`[e2e:${step}] ${message}`);
}

function mask(value: string | null | undefined): string {
  if (!value) {
    return String(value);
  }
  return `${value.slice(0, 4)}…(${value.length} chars)`;
}

function maskCard(pan: string): string {
  return `${pan.slice(0, 4)}…${pan.slice(-4)}`;
}

function summarizeUrl(raw: string | null): string {
  if (!raw) {
    return String(raw);
  }
  try {
    const url = new URL(raw);
    const queryKeys = [...url.searchParams.keys()];
    return `${url.origin}${url.pathname}${queryKeys.length > 0 ? `?[${queryKeys.join(",")}]` : ""}`;
  } catch {
    return `${raw.slice(0, 24)}…(no parseable)`;
  }
}

interface CapturedError {
  status: number | null;
  body: string;
}

function captureError(err: unknown): CapturedError {
  if (err instanceof WompiError) {
    return { status: err.statusCode ?? null, body: err.message };
  }
  return { status: null, body: err instanceof Error ? err.message : String(err) };
}

describe.skipIf(!process.env.WOMPI_E2E)("Wompi SV E2E smoke (real API, dev mode)", () => {
  const clientId = env("WOMPI_CLIENT_ID");
  const clientSecret = env("WOMPI_CLIENT_SECRET");
  const region = (env("WOMPI_REGION") ?? "sv") as WompiRegion;

  const state: {
    devMode: boolean;
    token: string | null;
    cvvVerdict: string | null;
    tokenizedApproved: boolean | null;
    threeDsVerdict: string | null;
    normalChargeVerdict: string | null;
    recurringId: string | null;
    recurringPutVerdict: string | null;
    recurringListVerdict: string | null;
  } = {
    devMode: false,
    token: null,
    cvvVerdict: null,
    tokenizedApproved: null,
    threeDsVerdict: null,
    normalChargeVerdict: null,
    recurringId: null,
    recurringPutVerdict: null,
    recurringListVerdict: null,
  };

  let wompi: WompiClient;
  // Number of `POST /Tokenizacion` requests actually issued. Must be 1: the
  // old 30s timeout aborted the ~31s request and the automatic retry created a
  // duplicate token server-side.
  let tokenizePostCount = 0;

  function sanitize(text: string): string {
    let out = text;
    const replacements: Array<[string, string]> = [];
    if (clientId) {
      replacements.push([clientId, mask(clientId)]);
    }
    if (clientSecret) {
      replacements.push([clientSecret, mask(clientSecret)]);
    }
    replacements.push([TEST_PAN, maskCard(TEST_PAN)]);
    if (state.token) {
      replacements.push([state.token, mask(state.token)]);
    }
    for (const [needle, replacement] of replacements) {
      out = out.split(needle).join(replacement);
    }
    return out;
  }

  function assertDevMode(): void {
    if (!state.devMode) {
      throw new Error(
        "ABORTADO: el negocio no está en modo desarrollo (estaProductivo !== false). No se crean transacciones."
      );
    }
  }

  beforeAll(() => {
    expect(existsSync(ENV_FILE), `falta ${ENV_FILE}`).toBe(true);
    expect(clientId, "falta WOMPI_CLIENT_ID").toBeTruthy();
    expect(clientSecret, "falta WOMPI_CLIENT_SECRET").toBeTruthy();
    expect(region, "WOMPI_REGION debe ser sv para este smoke test").toBe("sv");
    expect(getRegionEndpoints(region).apiUrl).toBe("https://api.wompi.sv");

    log("setup", `env file=${ENV_FILE}`);
    log("setup", `region=${region} clientId=${mask(clientId)} clientSecret=${mask(clientSecret)}`);

    wompi = new WompiClient({
      clientId: clientId ?? "",
      clientSecret: clientSecret ?? "",
      region,
      timeoutMs: CLIENT_TIMEOUT_MS,
      onRequest: (req) => {
        const pathname = new URL(req.url).pathname;
        log("http", `→ ${req.method} ${pathname}`);
        if (req.method === "POST" && pathname.endsWith("/Tokenizacion")) {
          tokenizePostCount++;
          log("http", `POST /Tokenizacion nº ${tokenizePostCount}`);
        }
      },
      onResponse: (res) => log("http", `← ${res.status} ${new URL(res.url).pathname}`),
    });
  });

  it(
    "paso 1-2: OAuth2 real + business.get() en modo desarrollo",
    async () => {
      // business.get() is the first authenticated call: it validates OAuth2 end to end.
      const business = await wompi.business.get();
      log(
        "business",
        `idAplicativo=${business.idAplicativo} nombre="${business.nombre}" ` +
          `estaProductivo=${business.estaProductivo} clientSecret=${mask(business.clientSecret)}`
      );

      // Hard gate: never create transactions outside development mode.
      expect(business.estaProductivo).toBe(false);
      state.devMode = business.estaProductivo === false;
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 3: paymentLinks.create() + lectura del enlace",
    async () => {
      assertDevMode();

      // The real `CrearEnlaceDto` expects `monto` in USD (minimum 0.01). The
      // legacy `precio` field was ignored by Wompi, so links were created with
      // `monto: null` (the payer chose the amount).
      const identificador = `wompikit-e2e-${Date.now()}`;
      const link = await wompi.paymentLinks.create({
        nombreProducto: "WompiKit E2E smoke test",
        monto: TEST_AMOUNT,
        infoProducto: {
          descripcionProducto: "Enlace de prueba creado por el smoke test E2E. No pagar.",
        },
        identificadorEnlaceComercio: identificador,
      });
      log(
        "payment-links",
        `create idEnlace=${link.idEnlace} estaProductivo=${link.estaProductivo} ` +
          `urlEnlace=${link.urlEnlace} urlQrCodeEnlace=${summarizeUrl(link.urlQrCodeEnlace)}`
      );
      expect(link.idEnlace).toBeTruthy();
      expect(link.urlEnlace).toBeTruthy();

      const fetched = await wompi.paymentLinks.get(String(link.idEnlace));
      log(
        "payment-links",
        `get(${fetched.idEnlace}) nombreProducto="${fetched.nombreProducto}" monto=${fetched.monto} ` +
          `typeof(monto)=${typeof fetched.monto} estaProductivo=${fetched.estaProductivo} ` +
          `nombreEnlace=${fetched.nombreEnlace}`
      );
      // `monto` must come back as a persisted number, not `null` (the amount
      // used to be dropped because the SDK sent `precio`) and not a string.
      expect(fetched.monto).toBe(TEST_AMOUNT);
      expect(typeof fetched.monto).toBe("number");
      // The API echoes the merchant identifier in `nombreEnlace`; that is where
      // `update()` must read it from (it is not returned as
      // `identificadorEnlaceComercio`).
      expect(fetched.nombreEnlace).toBe(identificador);

      // `PUT /EnlacePago/{id}` (`EditarEnlaceDto`) requires `nombreProducto`
      // and `identificadorEnlaceComercio`: a partial body answers `400`
      // ("El nombre del producto es requerido"), verified 2026-09-27. A
      // persisted `monto` proves the nested DTO and the amount are wired.
      const updated = await wompi.paymentLinks.update(String(link.idEnlace), {
        nombreProducto: "WompiKit E2E smoke test (actualizado)",
        identificadorEnlaceComercio: identificador,
        monto: 2.5,
      });
      log(
        "payment-links",
        `update nombreProducto="${updated.nombreProducto}" monto=${updated.monto} ` +
          `typeof(monto)=${typeof updated.monto}`
      );
      expect(updated.monto).toBe(2.5);

      // Re-read: the PUT response could echo the body without persisting it.
      const afterUpdate = await wompi.paymentLinks.get(String(link.idEnlace));
      log("payment-links", `get() post-PUT monto=${afterUpdate.monto}`);
      expect(afterUpdate.monto).toBe(2.5);
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 4: transactions.list() y forma de paginación",
    async () => {
      const page = await wompi.transactions.list({ page: 1, pageSize: 5 });
      log(
        "transactions",
        `list paginaActual=${page.paginaActual} cantidadPorPagina=${page.cantidadPorPagina} ` +
          `totalDeElementos=${page.totalDeElementos} totalPaginas=${page.totalPaginas} ` +
          `items=${page.resultado?.length ?? 0}`
      );
      const first = page.resultado?.[0];
      if (first) {
        log(
          "transactions",
          `primer item idTransaccion=${first.idTransaccion} esReal=${first.esReal} ` +
            `esAprobada=${first.esAprobada} resultadoTransaccion=${first.resultadoTransaccion} ` +
            `monto=${first.monto}`
        );
      }
      expect(Array.isArray(page.resultado) || page.resultado === null).toBe(true);
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 5: tokenization.create() con tarjeta de prueba",
    async () => {
      assertDevMode();

      // Count the account's tokens before/after the POST. A delta of exactly 1
      // proves the token was not duplicated (the old 30s timeout aborted the
      // ~31s request and the retry created a second token server-side).
      let tokensBefore: number | null = null;
      try {
        const before = await wompi.tokenization.list();
        tokensBefore = before.totalDeElementos;
        log(
          "tokenization",
          `list() antes: totalDeElementos=${tokensBefore} items=${before.resultado?.length ?? 0}`
        );
      } catch (err) {
        const captured = captureError(err);
        log(
          "tokenization",
          `list() antes ERROR status=${captured.status} body=${sanitize(captured.body)}`
        );
      }

      const startedAt = Date.now();
      const tokenized = await wompi.tokenization.create({
        numeroTarjeta: TEST_PAN,
        cvv: "123",
        mesVencimiento: 12,
        anioVencimiento: 2030,
        nombreEnTarjeta: "WOMPIKIT E2E",
      });
      const elapsedMs = Date.now() - startedAt;
      log(
        "tokenization",
        `create token=${mask(tokenized.token)} tarjetaEnmascarada=${tokenized.tarjetaEnmascarada} ` +
          `elapsedMs=${elapsedMs}`
      );
      expect(tokenized.token).toBeTruthy();
      state.token = tokenized.token;

      // No automatic retry: exactly one POST /Tokenizacion must have been sent
      // (the default timeout is now 90s here, well above the observed ~31s).
      log("tokenization", `POST /Tokenizacion emitidos=${tokenizePostCount} (se espera 1)`);
      expect(tokenizePostCount).toBe(1);

      // `GET /Tokenizacion` shape: the live API serializes the Spanish names
      // (`tokenId`, `providerId`, `tarjetaEnmascarada`, `fechaCreacion`), not
      // the spec's English ones, and none of them may be `undefined`.
      let tokensAfter: PagedResult<CardTokenOutput> | null = null;
      try {
        tokensAfter = await wompi.tokenization.list();
      } catch (err) {
        const captured = captureError(err);
        log(
          "tokenization",
          `list() después ERROR status=${captured.status} body=${sanitize(captured.body)}`
        );
      }
      if (tokensAfter) {
        const delta = tokensBefore === null ? null : tokensAfter.totalDeElementos - tokensBefore;
        log(
          "tokenization",
          `list() después: totalDeElementos=${tokensAfter.totalDeElementos} delta=${delta} (se espera 1: sin token duplicado)`
        );
        expect(delta).toBe(1);

        const newest = tokensAfter.resultado?.[0];
        if (newest) {
          const raw = newest as unknown as Record<string, unknown>;
          const missing = ["tokenId", "providerId", "tarjetaEnmascarada", "fechaCreacion"].filter(
            (key) => raw[key] === undefined
          );
          log(
            "tokenization",
            `primer token tokenId=${mask(newest.tokenId)} providerId=${newest.providerId} ` +
              `tarjetaEnmascarada=${newest.tarjetaEnmascarada} fechaCreacion=${newest.fechaCreacion}`
          );
          log("tokenization", `campos undefined=${JSON.stringify(missing)} (se espera [])`);
          expect(missing).toEqual([]);
        }
      }
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 6: transactions.createTokenized() con cvv=111",
    async () => {
      assertDevMode();
      if (!state.token) {
        throw new Error("Sin token del paso 5; no se puede cobrar tokenizado.");
      }

      // `cvv` is required by Wompi's docs and accepted by the live API even
      // though the published `CrearTransaccionTokenizadaSin3DsDto` does not
      // declare it. It is now part of the SDK's zod schema, so this call also
      // verifies the field is actually serialized (it used to be stripped).
      // Observed against the real API: `cvv: "111"` does NOT simulate a decline
      // on this endpoint (the charge is approved in dev mode; CVV 111 only
      // declines through the payment interface, per Wompi docs).
      const body = {
        monto: TEST_AMOUNT,
        emailCliente: "e2e@wompikit.dev",
        nombreCliente: "WompiKit E2E",
        tokenTarjeta: state.token,
        cvv: "111",
      };
      log(
        "tokenizada",
        `request createTokenized() body=${JSON.stringify({
          ...body,
          tokenTarjeta: mask(state.token),
        })}`
      );

      try {
        const res = await wompi.transactions.createTokenized(body);
        log(
          "tokenizada",
          `status=200 esAprobada=${res.esAprobada} mensaje=${res.mensaje} ` +
            `idTransaccion=${res.idTransaccion} monto=${res.monto} ` +
            `campos=${JSON.stringify(Object.keys(res))}`
        );
        state.tokenizedApproved = res.esAprobada === true;
        state.cvvVerdict = `cvv ACEPTADO por el API (respuesta 200, esAprobada=${res.esAprobada})`;

        if (res.idTransaccion) {
          const detail = await wompi.transactions.get(res.idTransaccion);
          log(
            "tokenizada",
            `detalle idTransaccion=${detail.idTransaccion} resultadoTransaccion=${detail.resultadoTransaccion} ` +
              `typeof=${typeof detail.resultadoTransaccion} formaPago=${detail.formaPago} ` +
              `typeof=${typeof detail.formaPago} esAprobada=${detail.esAprobada} esReal=${detail.esReal} ` +
              `mensaje=${detail.mensaje}`
          );
          // The live API serializes both enums as strings even though the spec
          // declares integers; the corrected types must surface them as-is
          // (never `undefined`).
          expect(detail.resultadoTransaccion).not.toBeUndefined();
          expect(detail.formaPago).not.toBeUndefined();
          expect(typeof detail.resultadoTransaccion).toBe("string");
          expect(typeof detail.formaPago).toBe("string");
          state.cvvVerdict = `cvv ACEPTADO por el API (resultadoTransaccion=${detail.resultadoTransaccion})`;

          // Pending question from the previous run: does GET /TransaccionCompra
          // list tokenized charges? Read right after the charge so ordering and
          // dev-mode filtering can be told apart. A listing failure must not
          // change the CVV verdict below, hence its own try/catch.
          try {
            const page = await wompi.transactions.list({ page: 1, pageSize: 20 });
            const listedIds = (page.resultado ?? []).map((tx) => tx.idTransaccion);
            log(
              "tokenizada",
              `list() paginaActual=${page.paginaActual} cantidadPorPagina=${page.cantidadPorPagina} ` +
                `totalDeElementos=${page.totalDeElementos} incluyeLaTxNueva=${listedIds.includes(
                  res.idTransaccion
                )}`
            );
          } catch (listErr) {
            const captured = captureError(listErr);
            log(
              "tokenizada",
              `list() ERROR status=${captured.status} body=${sanitize(captured.body)}`
            );
          }
        }
      } catch (err) {
        const captured = captureError(err);
        log("tokenizada", `ERROR status=${captured.status} body=${sanitize(captured.body)}`);
        state.cvvVerdict = `cvv RECHAZADO por el API (HTTP ${captured.status})`;
      }

      log("tokenizada", `veredicto: ${state.cvvVerdict}`);
      log("tokenizada", `aprobada=${state.tokenizedApproved} (se espera true en modo desarrollo)`);
      expect(state.cvvVerdict).not.toBeNull();
      expect(state.tokenizedApproved).toBe(true);
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 7: POST /TransaccionCompra/3DS (limitación conocida: exige aplicativo productivo)",
    async () => {
      assertDevMode();
      if (!state.token) {
        throw new Error("Sin token del paso 5; no se puede iniciar 3DS.");
      }

      // Known limitation (documented in guides/limitations): in development
      // mode the 3DS endpoint answers `400 AplicativoDebeEstarProductivo`, so
      // this step records the limitation instead of failing the run.
      try {
        const res = await wompi.transactions.create3DS({
          datosTarjetaTokenizada: { token: state.token, cvv: "123" },
          monto: TEST_AMOUNT,
          urlRedirect: "https://example.com/wompikit/e2e/3ds-return",
          nombre: "Ana",
          apellido: "Perez",
          email: "e2e@wompikit.dev",
          ciudad: "San Salvador",
          direccion: "Calle 1 casa 2",
          idPais: "SV",
          idRegion: "SV-SS",
          codigoPostal: "1101",
          telefono: "70000000",
        });
        log(
          "3ds",
          `status=200 idTransaccion=${res.idTransaccion} esReal=${res.esReal} monto=${res.monto} ` +
            `urlCompletarPago3Ds=${summarizeUrl(res.urlCompletarPago3Ds)}`
        );
        log(
          "3ds",
          "AVISO: el 3DS respondió en modo desarrollo; la limitación documentada ya no aplica"
        );
        log("3ds", "desafío 3DS NO completado (intencional)");
        state.threeDsVerdict = `200: la limitación ya no aplica (idTransaccion=${res.idTransaccion})`;
      } catch (err) {
        const captured = captureError(err);
        log("3ds", `ERROR status=${captured.status} body=${sanitize(captured.body)}`);
        state.threeDsVerdict = `HTTP ${captured.status}: limitación vigente (3DS exige aplicativo productivo)`;
        expect([400, 403]).toContain(captured.status);
      }
      log("3ds", `veredicto: ${state.threeDsVerdict}`);
      expect(state.threeDsVerdict).not.toBeNull();
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 8: POST /TransaccionCompra (limitación conocida: requiere habilitación de soporte)",
    async () => {
      assertDevMode();

      // Known limitation (documented in guides/limitations): without the
      // support-enabled permission, the direct (non-3DS) charge answers `403`
      // with an empty body. This step records the limitation instead of
      // failing the run. `esReal` is NOT asserted: in development mode the API
      // has been observed returning `true` even for non-real transactions.
      try {
        const res = await wompi.transactions.create({
          tarjetaCreditoDebido: {
            numeroTarjeta: TEST_PAN,
            cvv: "123",
            mesVencimiento: 12,
            anioVencimiento: 2030,
          },
          monto: TEST_AMOUNT,
          emailCliente: "e2e@wompikit.dev",
          nombreCliente: "WompiKit E2E",
          formaPago: 0,
          idExterno: `wompikit-e2e-card-${Date.now()}`,
        });
        log(
          "transaccion",
          `status=200 esReal=${res.esReal} esAprobada=${res.esAprobada} ` +
            `idTransaccion=${res.idTransaccion} codigoAutorizacion=${res.codigoAutorizacion} ` +
            `mensaje=${res.mensaje} formaPago=${res.formaPago} monto=${res.monto}`
        );
        log(
          "transaccion",
          "AVISO: el cobro sin 3DS respondió; la limitación documentada ya no aplica"
        );

        if (res.idTransaccion) {
          const detail = await wompi.transactions.get(res.idTransaccion);
          log(
            "transaccion",
            `detalle idTransaccion=${detail.idTransaccion} resultadoTransaccion=${detail.resultadoTransaccion} ` +
              `esReal=${detail.esReal} esAprobada=${detail.esAprobada} monto=${detail.monto}`
          );
        }
        state.normalChargeVerdict = `200: la limitación ya no aplica (idTransaccion=${res.idTransaccion})`;
      } catch (err) {
        const captured = captureError(err);
        log("transaccion", `ERROR status=${captured.status} body=${sanitize(captured.body)}`);
        state.normalChargeVerdict = `HTTP ${captured.status}: requiere habilitación de soporte`;
        expect([400, 403]).toContain(captured.status);
      }
      log("transaccion", `veredicto: ${state.normalChargeVerdict}`);
      expect(state.normalChargeVerdict).not.toBeNull();
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 9: recurring.create() + lectura del enlace recurrente",
    async () => {
      assertDevMode();

      // The real `CrearEnlacePagoRecurrenteDto` requires `nombre`, `monto`
      // (USD) and `diaDePago`. The legacy `precio` (cents) and `nombreProducto`
      // fields were ignored by Wompi, so recurring links were created without
      // a usable amount.
      const link = await wompi.recurring.create({
        nombre: "WompiKit E2E recurring smoke test",
        monto: TEST_AMOUNT,
        diaDePago: 15,
        descripcionProducto: "Enlace recurrente de prueba del smoke test E2E. No afiliar.",
      });
      log(
        "recurring",
        `create idEnlace=${link.idEnlace} estaProductivo=${link.estaProductivo} ` +
          `urlEnlace=${link.urlEnlace} urlQrCodeEnlace=${summarizeUrl(link.urlQrCodeEnlace)}`
      );
      expect(link.idEnlace).toBeTruthy();
      expect(link.urlEnlace).toBeTruthy();
      state.recurringId = String(link.idEnlace);

      // A persisted `monto` proves the amount field is wired to the real DTO
      // (a `precio` payload used to be dropped without an API error).
      const fetched = await wompi.recurring.get(String(link.idEnlace));
      log(
        "recurring",
        `get(${fetched.id}) nombre="${fetched.nombre}" monto=${fetched.monto} ` +
          `typeof(monto)=${typeof fetched.monto} diaDePago=${fetched.diaDePago} ` +
          `typeof(diaDePago)=${typeof fetched.diaDePago} estaActivo=${fetched.estaActivo}`
      );
      expect(fetched.monto).toBe(TEST_AMOUNT);
      expect(typeof fetched.monto).toBe("number");
      expect(fetched.diaDePago).toBe(15);
      expect(Number.isInteger(fetched.diaDePago)).toBe(true);
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 10: recurring.update() parcial — sondeo PUT { monto: 2.0 } sin nombre",
    async () => {
      assertDevMode();
      if (!state.recurringId) {
        throw new Error("Sin enlace recurrente del paso 9; no se puede sondear el PUT parcial.");
      }

      // The published `EditarEnlacePagoRecurrenteDto` marks `nombre` and `monto`
      // as required. `recurring.update()` validates its body with zod (which
      // requires `nombre`), so this probe goes through the raw HTTP client to
      // send exactly `{ monto: 2.0 }` and learn whether the API tolerates a
      // partial PUT. Result of the 2026-09-27 run: it does not (400 "El nombre
      // es un dato requerido."), consistent with `EditarEnlaceDto` for payment
      // links, which also enforces its required fields.
      try {
        const raw = await wompi.httpClient.request<Record<string, unknown>>(
          "PUT",
          `/EnlacePagoRecurrente/${state.recurringId}`,
          { body: { monto: 2.0 } }
        );
        log(
          "recurring",
          `PUT parcial ACEPTADO: monto=${raw.monto} nombre=${JSON.stringify(raw.nombre)} ` +
            `diaDePago=${raw.diaDePago}`
        );
        state.recurringPutVerdict = "200: acepta PUT parcial (relajar UpdateRecurringLinkInput)";
      } catch (err) {
        const captured = captureError(err);
        log(
          "recurring",
          `PUT parcial RECHAZADO status=${captured.status} body=${sanitize(captured.body)}`
        );
        state.recurringPutVerdict = `HTTP ${captured.status}: el required del swagger se cumple (no relajar)`;
      }

      // Re-read to see what the API actually persisted.
      try {
        const after = await wompi.recurring.get(state.recurringId);
        log(
          "recurring",
          `get() post-PUT monto=${after.monto} nombre=${JSON.stringify(after.nombre)} ` +
            `diaDePago=${after.diaDePago}`
        );
      } catch (err) {
        const captured = captureError(err);
        log(
          "recurring",
          `get() post-PUT ERROR status=${captured.status} body=${sanitize(captured.body)}`
        );
      }

      log("recurring", `veredicto PUT parcial: ${state.recurringPutVerdict}`);
      expect(state.recurringPutVerdict).not.toBeNull();
    },
    STEP_TIMEOUT_MS
  );

  it(
    "paso 11: sondeo GET /EnlacePagoRecurrente (listado) — el GET por id respondió 403",
    async () => {
      assertDevMode();

      // `GET /EnlacePagoRecurrente/{id}` answered `403` with an empty body in
      // the 2026-09-27 run even though `POST /EnlacePagoRecurrente` created the
      // link successfully. This read-only probe tells a module-wide permission
      // problem (the list also fails) apart from a GET-by-id quirk (the list
      // works and shows the persisted `monto` / `diaDePago`).
      try {
        const page = await wompi.recurring.list({ page: 1, pageSize: 5 });
        const items = page.resultado ?? [];
        log(
          "recurring",
          `list() paginaActual=${page.paginaActual} cantidadPorPagina=${page.cantidadPorPagina} ` +
            `totalDeElementos=${page.totalDeElementos} items=${items.length}`
        );
        const own = state.recurringId
          ? items.find((item) => item.id === state.recurringId)
          : undefined;
        for (const item of items.slice(0, 3)) {
          log(
            "recurring",
            `item id=${item.id} nombre=${JSON.stringify(item.nombre)} monto=${item.monto} ` +
              `typeof(monto)=${typeof item.monto} diaDePago=${item.diaDePago} ` +
              `typeof(diaDePago)=${typeof item.diaDePago} estaActivo=${item.estaActivo} ` +
              `esElCreado=${item.id === state.recurringId}`
          );
        }
        log("recurring", `el enlace creado aparece en el listado=${own !== undefined}`);
        state.recurringListVerdict = "200: el listado funciona (el 403 es del GET por id)";
      } catch (err) {
        const captured = captureError(err);
        log("recurring", `list() ERROR status=${captured.status} body=${sanitize(captured.body)}`);
        state.recurringListVerdict = `HTTP ${captured.status}: el módulo recurrente no es legible para este aplicativo`;
      }
      log("recurring", `veredicto listado: ${state.recurringListVerdict}`);
      expect(state.recurringListVerdict).not.toBeNull();
    },
    STEP_TIMEOUT_MS
  );
});
