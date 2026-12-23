"use client";

import { useEffect, useState } from "react";

interface LabHealth {
  status: string;
  provider: string;
  simulation: boolean;
  contractVersion: string;
  time: string;
}

interface LabState {
  seed: number;
  clock: string;
  scenario: { scenario: string; remaining: number; persistent: boolean } | null;
  counts: {
    links: number;
    transactions: number;
    requests: number;
    webhooks: number;
    tokens: number;
  };
}

interface LabScenarioEntry {
  name: string;
  category: string;
  description: string;
}

interface LabTransaction {
  id: string;
  amountCents: number;
  state: string;
  createdAt: string;
  idExterno: string | null;
  history: Array<{ from: string | null; to: string; at: string; reason: string }>;
}

interface LabRequest {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  correlationId: string;
}

interface LabWebhook {
  id: string;
  transactionId: string;
  status: string;
  attempts: number;
  signatureValid: boolean;
  synthetic: boolean;
  result: string;
  createdAt: string;
}

type LabView = "inicio" | "escenarios" | "solicitudes" | "transacciones" | "webhooks" | "reloj";

const VIEWS: Array<{ key: LabView; label: string }> = [
  { key: "inicio", label: "Inicio Lab" },
  { key: "escenarios", label: "Escenarios" },
  { key: "solicitudes", label: "Inspector de solicitudes" },
  { key: "transacciones", label: "Transacciones ficticias" },
  { key: "webhooks", label: "Webhooks" },
  { key: "reloj", label: "Reloj y estado" },
];

export function LabPanel() {
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:4010");
  const [adminToken, setAdminToken] = useState("");
  const [view, setView] = useState<LabView>("inicio");
  const [online, setOnline] = useState<boolean | null>(null);
  const [health, setHealth] = useState<LabHealth | null>(null);
  const [state, setState] = useState<LabState | null>(null);
  const [scenarios, setScenarios] = useState<LabScenarioEntry[]>([]);
  const [transactions, setTransactions] = useState<LabTransaction[]>([]);
  const [requests, setRequests] = useState<LabRequest[]>([]);
  const [webhooks, setWebhooks] = useState<LabWebhook[]>([]);
  const [message, setMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [lastResult, setLastResult] = useState<string>("Sin ejecuciones todavía");

  const headers = (): HeadersInit => ({
    Accept: "application/json",
    ...(adminToken ? { "x-lab-admin-token": adminToken } : {}),
  });

  const refresh = async (url = baseUrl, token = adminToken) => {
    const clean = url.replace(/\/+$/, "");
    try {
      const healthRes = await fetch(`${clean}/_lab/health`, {
        headers: { Accept: "application/json" },
      });
      if (!healthRes.ok) throw new Error(`HTTP ${healthRes.status}`);
      const healthData = (await healthRes.json()) as LabHealth;
      setHealth(healthData);
      setOnline(true);

      const h: Record<string, string> = token ? { "x-lab-admin-token": token } : {};
      const [stateRes, scenRes, txRes, reqRes, whRes] = await Promise.all([
        fetch(`${clean}/_lab/state`, { headers: h }),
        fetch(`${clean}/_lab/scenarios`, { headers: h }),
        fetch(`${clean}/_lab/transactions`, { headers: h }),
        fetch(`${clean}/_lab/requests?limit=30`, { headers: h }),
        fetch(`${clean}/_lab/webhooks`, { headers: h }),
      ]);
      if ([stateRes, scenRes, txRes, reqRes, whRes].some((r) => r.status === 401)) {
        setMessage("El servidor requiere token de administración para las rutas /_lab/*.");
        return;
      }
      setState((await stateRes.json()) as LabState);
      setScenarios(((await scenRes.json()) as { scenarios: LabScenarioEntry[] }).scenarios ?? []);
      setTransactions(
        ((await txRes.json()) as { transactions: LabTransaction[] }).transactions ?? []
      );
      setRequests(((await reqRes.json()) as { requests: LabRequest[] }).requests ?? []);
      setWebhooks(((await whRes.json()) as { webhooks: LabWebhook[] }).webhooks ?? []);
    } catch {
      setOnline(false);
      setHealth(null);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: initial load only
  useEffect(() => {
    void refresh();
  }, []);

  const prepareScenario = async (name: string) => {
    try {
      const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/_lab/scenario`, {
        method: "PUT",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "wompi-sv", scenario: name }),
      });
      const data = (await response.json()) as { scenario?: { scenario: string } };
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setLastResult(`Escenario «${data.scenario?.scenario ?? name}» preparado (una petición).`);
      await refresh();
    } catch (err) {
      setMessage(
        `No se pudo preparar el escenario: ${err instanceof Error ? err.message : "error"}.`
      );
    }
  };

  const resetLab = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setMessage(
        "El reset borra escenarios, enlaces y transacciones simuladas. Confirma para continuar."
      );
      return;
    }
    try {
      const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/_lab/reset`, {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setConfirmReset(false);
      setLastResult("Estado del laboratorio reiniciado.");
      await refresh();
    } catch (err) {
      setMessage(`No se pudo reiniciar: ${err instanceof Error ? err.message : "error"}.`);
    }
  };

  const advanceClock = async (ms: number) => {
    try {
      const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/_lab/clock/advance`, {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ ms }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setLastResult(`Reloj simulado avanzado ${ms} ms.`);
      await refresh();
    } catch (err) {
      setMessage(`No se pudo avanzar el reloj: ${err instanceof Error ? err.message : "error"}.`);
    }
  };

  return (
    <div className="lab-panel">
      <div className="wk-simulation-banner" style={{ marginBottom: 16 }}>
        SIMULACIÓN — NO MUEVE DINERO REAL · Integration Lab SV (experimental)
      </div>

      <div className="wk-card" style={{ marginBottom: 16 }}>
        <div className="field-label" style={{ marginBottom: 8 }}>
          Conexión al laboratorio local
        </div>
        <div className="inline-row">
          <label className="field" style={{ flex: "1 1 240px" }}>
            <span className="field-help">URL REST local</span>
            <input
              className="input mono"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              aria-label="URL REST del laboratorio"
            />
          </label>
          <label className="field" style={{ flex: "0 1 220px" }}>
            <span className="field-help">Token de administración (si aplica)</span>
            <input
              className="input mono"
              type="password"
              value={adminToken}
              onChange={(e) => setAdminToken(e.target.value)}
              aria-label="Token de administración del laboratorio"
            />
          </label>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              setConfirmReset(false);
              void refresh();
            }}
            style={{ alignSelf: "end" }}
          >
            Conectar
          </button>
        </div>
        <p className="field-help" style={{ marginTop: 8 }}>
          OAuth local: <span className="mono">{baseUrl.replace("4010", "4011")}/connect/token</span>{" "}
          · Credenciales de demo: <span className="mono">demo_client_id / demo_secret</span>
        </p>
      </div>

      {online === false && (
        <div className="wk-alert wk-alert-warning" role="status">
          <div>
            <strong>Servidor local no disponible.</strong> Para levantarlo desde la raíz del
            monorepo:
            <pre className="wk-code" style={{ marginTop: 8 }}>
              {
                "pnpm --filter @wompikit/integration-lab build\nnode packages/integration-lab/dist/cli.js start"
              }
            </pre>
            O con Docker Compose:{" "}
            <span className="mono">cd packages/integration-lab && docker compose up --build</span>.
          </div>
        </div>
      )}

      {message && (
        <div
          className="wk-alert wk-alert-info"
          role="status"
          aria-live="polite"
          style={{ marginBottom: 16 }}
        >
          {message}
        </div>
      )}

      {online && health && (
        <>
          <div className="tab-buttons" role="tablist" aria-label="Secciones del Integration Lab SV">
            {VIEWS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={view === item.key}
                className="tab-btn"
                onClick={() => setView(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {view === "inicio" && (
            <div className="wk-grid wk-grid-2">
              <div className="wk-card wk-stat">
                <span className="wk-stat-label">Servidor local</span>
                <span className="wk-badge wk-badge-success">Activo</span>
                <span className="wk-stat-context">
                  Contrato {health.contractVersion} · {health.provider}
                </span>
              </div>
              <div className="wk-card wk-stat">
                <span className="wk-stat-label">Adaptador Wompi SV</span>
                <span className="wk-stat-value" style={{ fontSize: 20 }}>
                  Emulación local
                </span>
                <span className="wk-stat-context">Nunca contacta con Wompi</span>
              </div>
              <div className="wk-card wk-stat">
                <span className="wk-stat-label">Escenario activo</span>
                <span className="wk-stat-value" style={{ fontSize: 20 }}>
                  {state?.scenario?.scenario ?? "Ninguno"}
                </span>
                <span className="wk-stat-context">
                  {state?.scenario ? `Restantes: ${state.scenario.remaining}` : "Flujo normal"}
                </span>
              </div>
              <div className="wk-card wk-stat">
                <span className="wk-stat-label">Último resultado</span>
                <span className="wk-stat-value" style={{ fontSize: 18 }}>
                  {lastResult}
                </span>
                <span className="wk-stat-context">
                  {state?.counts.transactions ?? 0} transacciones · {state?.counts.webhooks ?? 0}{" "}
                  webhooks
                </span>
              </div>
            </div>
          )}

          {view === "escenarios" && (
            <div className="lab-scenarios">
              <p className="field-help" style={{ marginBottom: 12 }}>
                Cada escenario se aplica a la siguiente petición que coincida. Los botones llaman a
                la API real del laboratorio.
              </p>
              <div className="lab-scenario-grid">
                {scenarios.map((scenario) => (
                  <div key={scenario.name} className="wk-card">
                    <div className="inline-row" style={{ justifyContent: "space-between" }}>
                      <strong className="mono">{scenario.name}</strong>
                      <span className="wk-badge wk-badge-neutral">{scenario.category}</span>
                    </div>
                    <p className="field-help" style={{ margin: "8px 0 12px" }}>
                      {scenario.description}
                    </p>
                    <button
                      className="btn btn-primary btn-block"
                      type="button"
                      onClick={() => void prepareScenario(scenario.name)}
                    >
                      Preparar escenario
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {view === "solicitudes" && (
            <div className="wk-table-wrap">
              <table className="wk-table">
                <caption className="field-help" style={{ textAlign: "left", padding: 12 }}>
                  Registro redactado de peticiones (sin PAN, CVV ni secretos)
                </caption>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Método</th>
                    <th>Ruta</th>
                    <th>HTTP</th>
                    <th>Duración</th>
                    <th>Correlación</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.length === 0 && (
                    <tr>
                      <td colSpan={6}>Aún no hay solicitudes registradas.</td>
                    </tr>
                  )}
                  {requests.map((item) => (
                    <tr key={item.id}>
                      <td className="mono">{item.id}</td>
                      <td className="mono">{item.method}</td>
                      <td className="mono">{item.path}</td>
                      <td>{item.status}</td>
                      <td>{item.durationMs} ms</td>
                      <td className="mono">{item.correlationId || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === "transacciones" && (
            <div className="wk-table-wrap">
              <table className="wk-table">
                <caption className="field-help" style={{ textAlign: "left", padding: 12 }}>
                  Transacciones ficticias del laboratorio (no son cobros reales)
                </caption>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Monto USD</th>
                    <th>Estado</th>
                    <th>Transiciones</th>
                    <th>Fecha simulada</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={5}>No hay transacciones simuladas todavía.</td>
                    </tr>
                  )}
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="mono">{tx.id}</td>
                      <td>${(tx.amountCents / 100).toFixed(2)}</td>
                      <td>
                        <span className="wk-badge wk-badge-warning">{tx.state}</span>
                      </td>
                      <td>{tx.history.length}</td>
                      <td className="mono">{tx.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === "webhooks" && (
            <div className="wk-table-wrap">
              <table className="wk-table">
                <caption className="field-help" style={{ textAlign: "left", padding: 12 }}>
                  Entregas de webhooks de prueba (firma HMAC-SHA256)
                </caption>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Transacción</th>
                    <th>Estado</th>
                    <th>Firma</th>
                    <th>Intentos</th>
                    <th>Sintético</th>
                  </tr>
                </thead>
                <tbody>
                  {webhooks.length === 0 && (
                    <tr>
                      <td colSpan={6}>No hay entregas registradas.</td>
                    </tr>
                  )}
                  {webhooks.map((wh) => (
                    <tr key={wh.id}>
                      <td className="mono">{wh.id}</td>
                      <td className="mono">{wh.transactionId}</td>
                      <td>{wh.status}</td>
                      <td>{wh.signatureValid ? "Válida" : "Inválida"}</td>
                      <td>{wh.attempts}</td>
                      <td>{wh.synthetic ? "Sí" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === "reloj" && (
            <div className="wk-card" style={{ maxWidth: 680 }}>
              <div className="wk-stat" style={{ marginBottom: 16 }}>
                <span className="wk-stat-label">Reloj simulado</span>
                <span className="wk-stat-value mono" style={{ fontSize: 22 }}>
                  {state?.clock ?? health.time}
                </span>
                <span className="wk-stat-context">
                  Diferente del reloj local real · Semilla {state?.seed ?? "—"}
                </span>
              </div>
              <div className="inline-row" style={{ marginBottom: 16 }}>
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={() => void advanceClock(60_000)}
                >
                  Avanzar 1 minuto
                </button>
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={() => void advanceClock(900_000)}
                >
                  Avanzar 15 minutos
                </button>
              </div>
              <div className="wk-alert wk-alert-danger">
                <div>
                  <strong>Reiniciar estado</strong>
                  <p className="field-help">
                    Borra escenarios activos, enlaces, transacciones y registros de solicitudes. No
                    afecta dinero real porque no existe.
                  </p>
                  <button
                    className="btn btn-danger"
                    type="button"
                    style={{ marginTop: 8 }}
                    onClick={() => void resetLab()}
                  >
                    {confirmReset ? "Confirmar reset" : "Reset del laboratorio"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
