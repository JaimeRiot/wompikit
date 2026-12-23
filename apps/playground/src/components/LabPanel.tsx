"use client";

import { Fragment, type KeyboardEvent, useEffect, useState } from "react";
import { CopyButton } from "./CopyButton";
import { CheckCircleIcon, FlaskIcon, RotateCcwIcon, TerminalIcon, XCircleIcon } from "./icons";

interface LabHealth {
  status: string;
  provider: string;
  simulation: boolean;
  contractVersion: string;
  verifiedAt?: string;
  time: string;
}

interface LabState {
  seed: number;
  clock: string;
  scenario: {
    scenario: string;
    remaining: number;
    persistent: boolean;
    when?: { method?: string; path?: string };
  } | null;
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
  defaultWhen?: { method?: string; path?: string };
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
  body?: unknown;
}

interface LabWebhook {
  id: string;
  transactionId: string;
  url?: string | null;
  status: string;
  attempts: number;
  responseStatus?: number | null;
  error?: string | null;
  signatureValid: boolean;
  synthetic: boolean;
  result: string;
  createdAt: string;
}

type LabView = "inicio" | "escenarios" | "solicitudes" | "transacciones" | "webhooks" | "reloj";

const VIEWS: Array<{ key: LabView; label: string }> = [
  { key: "inicio", label: "Inicio" },
  { key: "escenarios", label: "Escenarios" },
  { key: "solicitudes", label: "Solicitudes" },
  { key: "transacciones", label: "Transacciones" },
  { key: "webhooks", label: "Webhooks" },
  { key: "reloj", label: "Reloj y reset" },
];

const CATEGORY_LABELS: Record<string, string> = {
  outcome: "Resultado",
  auth: "Autenticación",
  error: "Error",
  timeout: "Timeout",
  webhook: "Webhook",
};

const CATEGORY_TONE: Record<string, string> = {
  outcome: "wk-badge wk-badge-info",
  auth: "wk-badge wk-badge-warning",
  error: "wk-badge wk-badge-danger",
  timeout: "wk-badge wk-badge-warning",
  webhook: "wk-badge wk-badge-neutral",
};

const FILTERS: Array<{ key: string; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "outcome", label: "Resultado" },
  { key: "auth", label: "Autenticación" },
  { key: "error", label: "Error" },
  { key: "timeout", label: "Timeout" },
  { key: "webhook", label: "Webhook" },
];

const TX_STATE_LABEL: Record<string, string> = {
  created: "Creada",
  pending: "Pendiente",
  approved: "Aprobada",
  declined: "Rechazada",
  expired: "Expirada",
};

const TX_STATE_TONE: Record<string, string> = {
  created: "wk-badge wk-badge-info",
  pending: "wk-badge wk-badge-warning",
  approved: "wk-badge wk-badge-success",
  declined: "wk-badge wk-badge-danger",
  expired: "wk-badge wk-badge-neutral",
};

const WEBHOOK_STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  delivered: "Entregado",
  failed: "Fallido",
  blocked: "Bloqueado",
  dropped: "Descartado",
};

const WEBHOOK_STATUS_TONE: Record<string, string> = {
  pending: "wk-badge wk-badge-warning",
  delivered: "wk-badge wk-badge-success",
  failed: "wk-badge wk-badge-danger",
  blocked: "wk-badge wk-badge-warning",
  dropped: "wk-badge wk-badge-neutral",
};

const START_COMMANDS = [
  "pnpm --filter @wompikit/integration-lab build",
  "node packages/integration-lab/dist/cli.js start",
].join("\n");
const DOCKER_COMMAND = "cd packages/integration-lab && docker compose up --build";

function statusTone(status: number): string {
  if (status >= 500) return "status-code status-code-danger";
  if (status >= 400) return "status-code status-code-warning";
  if (status >= 300) return "status-code status-code-info";
  return "status-code status-code-success";
}

function methodTone(method: string): string {
  return `method-badge method-${method.toLowerCase()}`;
}

function formatBody(body: unknown): string {
  if (body === undefined || body === null) return "Sin cuerpo";
  if (typeof body === "string") return body;
  try {
    return JSON.stringify(body, null, 2);
  } catch {
    return String(body);
  }
}

export function LabPanel({ active = true }: { active?: boolean }) {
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
  const [showConfig, setShowConfig] = useState(false);
  const [lastResult, setLastResult] = useState("Sin acciones todavía");
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [scenarioFilter, setScenarioFilter] = useState("all");
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [busyScenario, setBusyScenario] = useState<string | null>(null);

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
        setMessage("Esta instancia exige x-lab-admin-token para las rutas /_lab/*.");
        return;
      }
      setState((await stateRes.json()) as LabState);
      setScenarios(((await scenRes.json()) as { scenarios: LabScenarioEntry[] }).scenarios ?? []);
      setTransactions(
        ((await txRes.json()) as { transactions: LabTransaction[] }).transactions ?? []
      );
      setRequests(((await reqRes.json()) as { requests: LabRequest[] }).requests ?? []);
      setWebhooks(((await whRes.json()) as { webhooks: LabWebhook[] }).webhooks ?? []);
      setMessage("");
    } catch {
      setOnline(false);
      setHealth(null);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh when the surface becomes visible
  useEffect(() => {
    if (active) void refresh();
  }, [active]);

  const prepareScenario = async (name: string) => {
    setBusyScenario(name);
    try {
      const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/_lab/scenario`, {
        method: "PUT",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "wompi-sv", scenario: name }),
      });
      const data = (await response.json()) as { scenario?: { scenario: string } };
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setLastResult(`«${data.scenario?.scenario ?? name}» armado para 1 petición`);
      await refresh();
    } catch (err) {
      setMessage(`No se pudo armar el escenario: ${err instanceof Error ? err.message : "error"}.`);
    } finally {
      setBusyScenario(null);
    }
  };

  const resetLab = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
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
      setExpandedTxId(null);
      setSelectedRequestId(null);
      setLastResult("Estado reiniciado");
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
      setLastResult(`Reloj +${ms} ms`);
      await refresh();
    } catch (err) {
      setMessage(`No se pudo avanzar el reloj: ${err instanceof Error ? err.message : "error"}.`);
    }
  };

  const handleViewKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % VIEWS.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + VIEWS.length) % VIEWS.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = VIEWS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextView = VIEWS[nextIndex];
    setView(nextView.key);
    document.getElementById(`lab-tab-${nextView.key}`)?.focus();
  };

  const cleanUrl = baseUrl.replace(/\/+$/, "");
  const oauthUrl = `${cleanUrl.replace("4010", "4011")}/connect/token`;
  const sortedRequests = [...requests].reverse();
  const selectedRequest =
    requests.find((item) => item.id === selectedRequestId) ?? sortedRequests[0] ?? null;
  const filteredScenarios = scenarios.filter(
    (scenario) => scenarioFilter === "all" || scenario.category === scenarioFilter
  );
  const categoryCount = (key: string) =>
    key === "all"
      ? scenarios.length
      : scenarios.filter((scenario) => scenario.category === key).length;

  return (
    <div className="page lab-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Integration Lab SV</h1>
          <p className="page-desc">
            Emulador local y determinista de la API Wompi SV. Las pruebas se ejecutan en tu equipo y
            no tocan la API real.
          </p>
        </div>
      </div>

      <div className="sim-banner" role="note">
        <FlaskIcon size={15} />
        <span>SIMULACIÓN — NO MUEVE DINERO REAL · Integration Lab SV (experimental)</span>
      </div>

      {online && health && !showConfig ? (
        <div className="lab-connection-bar panel">
          <div className="lab-connection-summary">
            <span className="wk-badge wk-badge-success">
              <span className="status-dot" aria-hidden="true" />
              Conectado
            </span>
            <code className="lab-endpoint">{cleanUrl}</code>
            <span className="lab-contract">
              REST + OAuth locales · contrato {health.contractVersion}
            </span>
          </div>
          <div className="inline-actions">
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={() => void refresh()}
            >
              <RotateCcwIcon size={14} />
              Actualizar
            </button>
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={() => setShowConfig(true)}
            >
              Configurar
            </button>
          </div>
        </div>
      ) : (
        <div className="panel lab-connection-form">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Conexión al emulador</h2>
              <p className="panel-desc">
                Indica la dirección local del emulador. El token de administración solo es necesario
                si la instancia lo exige.
              </p>
            </div>
            <span
              className={`wk-badge ${
                online === null
                  ? "wk-badge-neutral"
                  : online
                    ? "wk-badge-success"
                    : "wk-badge-warning"
              }`}
            >
              {online === null ? "Buscando servidor…" : online ? "Conectado" : "Sin conexión"}
            </span>
          </div>
          <div className="connection-fields">
            <label className="field">
              <span className="label">URL REST local</span>
              <input
                className="input mono"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                aria-label="URL REST del laboratorio"
              />
            </label>
            <label className="field">
              <span className="label">Token de administración (opcional)</span>
              <input
                className="input mono"
                type="password"
                value={adminToken}
                onChange={(e) => setAdminToken(e.target.value)}
                aria-label="Token de administración del laboratorio"
              />
            </label>
          </div>
          <div className="inline-actions">
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void refresh();
              }}
            >
              Conectar
            </button>
            {online && showConfig && (
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setShowConfig(false)}
              >
                Cancelar
              </button>
            )}
          </div>
          <p className="helper">
            OAuth: <code>{oauthUrl}</code> · credenciales demo:{" "}
            <code>demo_client_id / demo_secret</code>
          </p>

          {online === false && (
            <div className="notice notice-warning" role="status">
              <TerminalIcon size={16} />
              <div className="notice-body">
                <p>
                  <strong>Servidor no disponible en {cleanUrl}.</strong> Levántalo desde la raíz del
                  repositorio:
                </p>
                <div className="code-block">
                  <div className="code-head">
                    <span>Terminal</span>
                    <CopyButton text={START_COMMANDS} />
                  </div>
                  <pre>{START_COMMANDS}</pre>
                </div>
                <p className="helper">
                  O con Docker: <code>{DOCKER_COMMAND}</code>
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {message && (
        <div className="notice notice-info" role="status" aria-live="polite">
          <p>{message}</p>
        </div>
      )}

      {online && health && (
        <>
          <div className="tabs" role="tablist" aria-label="Secciones del Integration Lab SV">
            {VIEWS.map((item, index) => (
              <button
                key={item.key}
                id={`lab-tab-${item.key}`}
                type="button"
                role="tab"
                aria-selected={view === item.key}
                aria-controls={`lab-panel-${item.key}`}
                tabIndex={view === item.key ? 0 : -1}
                className="tab"
                onClick={() => setView(item.key)}
                onKeyDown={(event) => handleViewKeyDown(event, index)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <section
            id={`lab-panel-${view}`}
            role="tabpanel"
            aria-labelledby={`lab-tab-${view}`}
            className="tab-panel"
          >
            {view === "inicio" && (
              <div className="stack">
                <div className="stat-grid">
                  <div className="stat-tile">
                    <span className="stat-label">Servidor local</span>
                    <span className="stat-value">
                      <span className="status-dot status-dot-success" aria-hidden="true" />
                      Activo
                    </span>
                    <span className="stat-context mono">{cleanUrl}</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-label">Adaptador</span>
                    <span className="stat-value">Wompi SV</span>
                    <span className="stat-context">
                      Contrato {health.contractVersion}
                      {health.verifiedAt ? ` · verificado ${health.verifiedAt}` : ""}
                    </span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-label">Escenario activo</span>
                    <span className="stat-value stat-value-mono">
                      {state?.scenario?.scenario ?? "Ninguno"}
                    </span>
                    <span className="stat-context">
                      {state?.scenario
                        ? `${state.scenario.remaining} ${
                            state.scenario.remaining === 1
                              ? "petición restante"
                              : "peticiones restantes"
                          }`
                        : "Sin escenario armado"}
                    </span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-label">Último resultado</span>
                    <span className="stat-value stat-value-sm">{lastResult}</span>
                    <span className="stat-context">
                      Se actualiza al preparar escenarios, avanzar el reloj o reiniciar.
                    </span>
                  </div>
                </div>

                <div className="workspace workspace-even">
                  <div className="panel">
                    <div className="panel-head">
                      <div>
                        <h2 className="panel-title">Estado del laboratorio</h2>
                        <p className="panel-desc">
                          Máquina de estados:{" "}
                          <code>created → pending → approved | declined | expired</code>. Los
                          estados finales son inmutables.
                        </p>
                      </div>
                    </div>
                    <div className="metric-row">
                      <div>
                        <span className="metric-value tabular">{state?.counts.links ?? 0}</span>
                        <span className="metric-label">Enlaces</span>
                      </div>
                      <div>
                        <span className="metric-value tabular">
                          {state?.counts.transactions ?? 0}
                        </span>
                        <span className="metric-label">Transacciones</span>
                      </div>
                      <div>
                        <span className="metric-value tabular">{state?.counts.requests ?? 0}</span>
                        <span className="metric-label">Peticiones</span>
                      </div>
                      <div>
                        <span className="metric-value tabular">{state?.counts.webhooks ?? 0}</span>
                        <span className="metric-label">Webhooks</span>
                      </div>
                      <div>
                        <span className="metric-value tabular">{state?.counts.tokens ?? 0}</span>
                        <span className="metric-label">Tokens</span>
                      </div>
                    </div>
                    <dl className="kv">
                      <dt>Semilla</dt>
                      <dd className="mono">{state?.seed ?? "—"}</dd>
                      <dt>Reloj virtual</dt>
                      <dd className="mono">{state?.clock ?? health.time}</dd>
                      <dt>Escenario</dt>
                      <dd className="mono">{state?.scenario?.scenario ?? "ninguno"}</dd>
                    </dl>
                  </div>

                  <div className="panel">
                    <div className="panel-head">
                      <div>
                        <h2 className="panel-title">Contrato y seguridad</h2>
                        <p className="panel-desc">
                          Lo que emula el laboratorio y lo que nunca guarda.
                        </p>
                      </div>
                    </div>
                    <dl className="kv">
                      <dt>REST</dt>
                      <dd className="mono">{cleanUrl}</dd>
                      <dt>OAuth</dt>
                      <dd className="mono">{oauthUrl}</dd>
                      <dt>Webhooks</dt>
                      <dd>
                        HMAC-SHA256 sobre el cuerpo crudo · <code>x-lab-simulation: true</code>
                      </dd>
                      <dt>CORS</dt>
                      <dd>
                        Solo orígenes loopback · sin comodín <code>*</code>
                      </dd>
                      <dt>Registro</dt>
                      <dd>PAN, CVV y secretos redactados antes de guardar</dd>
                    </dl>
                    <p className="helper">
                      Los IDs, montos en centavos y sellos de tiempo salen del motor determinista;
                      ninguna petición sale de localhost.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {view === "escenarios" && (
              <div className="stack">
                <div className="section-head">
                  <div>
                    <h2 className="section-title">Escenarios inyectables</h2>
                    <p className="panel-desc">
                      Cada botón arma la siguiente petición que coincida con la ruta indicada. Se
                      consume una vez.
                    </p>
                  </div>
                </div>

                <fieldset
                  className="filter-row field-reset"
                  aria-label="Filtrar escenarios por tipo"
                >
                  {FILTERS.map((filter) => (
                    <button
                      key={filter.key}
                      type="button"
                      className="filter-chip"
                      aria-pressed={scenarioFilter === filter.key}
                      onClick={() => setScenarioFilter(filter.key)}
                    >
                      {filter.label}
                      <span className="filter-count">{categoryCount(filter.key)}</span>
                    </button>
                  ))}
                </fieldset>

                {filteredScenarios.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-title">Sin escenarios</span>
                    <span className="empty-desc">No hay escenarios en esta categoría.</span>
                  </div>
                ) : (
                  <div className="scenario-grid">
                    {filteredScenarios.map((scenario) => {
                      const isActive = state?.scenario?.scenario === scenario.name;
                      return (
                        <article
                          key={scenario.name}
                          className={`scenario-card${isActive ? " is-active" : ""}`}
                        >
                          <div className="scenario-top">
                            <span
                              className={
                                CATEGORY_TONE[scenario.category] ?? "wk-badge wk-badge-neutral"
                              }
                            >
                              {CATEGORY_LABELS[scenario.category] ?? scenario.category}
                            </span>
                            {isActive && <span className="wk-badge wk-badge-info">Activo</span>}
                          </div>
                          <h3 className="scenario-name mono">{scenario.name}</h3>
                          <p className="scenario-desc">{scenario.description}</p>
                          <div className="scenario-target mono">
                            {scenario.defaultWhen
                              ? `${scenario.defaultWhen.method} ${scenario.defaultWhen.path}`
                              : "Cualquier ruta"}
                          </div>
                          <button
                            className="btn btn-secondary btn-block"
                            type="button"
                            disabled={busyScenario === scenario.name}
                            onClick={() => void prepareScenario(scenario.name)}
                          >
                            {busyScenario === scenario.name ? "Preparando…" : "Preparar escenario"}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {view === "solicitudes" && (
              <div className="workspace workspace-inspector">
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title">Solicitudes</h2>
                      <p className="panel-desc">
                        Últimas 30 peticiones · registro redactado (sin PAN, CVV ni secretos).
                      </p>
                    </div>
                  </div>
                  {sortedRequests.length === 0 ? (
                    <div className="empty-state">
                      <TerminalIcon size={20} />
                      <span className="empty-title">Sin solicitudes</span>
                      <span className="empty-desc">
                        Ejecuta una petición contra el emulador para verla aquí.
                      </span>
                    </div>
                  ) : (
                    <div className="request-list">
                      {sortedRequests.map((item) => {
                        const selected = selectedRequest?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={`request-row${selected ? " is-selected" : ""}`}
                            aria-pressed={selected}
                            onClick={() => setSelectedRequestId(item.id)}
                          >
                            <span className={methodTone(item.method)}>{item.method}</span>
                            <span className="request-main">
                              <span className="request-path mono">{item.path}</span>
                              <span className="request-meta">
                                {item.durationMs} ms · {item.timestamp}
                              </span>
                            </span>
                            <span className={statusTone(item.status)}>{item.status}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title">Detalle de la solicitud</h2>
                      <p className="panel-desc">Método, ruta, respuesta y cuerpo redactado.</p>
                    </div>
                  </div>
                  {!selectedRequest ? (
                    <div className="empty-state">
                      <TerminalIcon size={20} />
                      <span className="empty-title">Sin detalle</span>
                      <span className="empty-desc">
                        Selecciona una solicitud de la lista para inspeccionarla.
                      </span>
                    </div>
                  ) : (
                    <div className="stack">
                      <div className="request-detail-head">
                        <span className={methodTone(selectedRequest.method)}>
                          {selectedRequest.method}
                        </span>
                        <code className="request-detail-path">{selectedRequest.path}</code>
                        <span className={statusTone(selectedRequest.status)}>
                          {selectedRequest.status}
                        </span>
                      </div>
                      <dl className="kv">
                        <dt>ID</dt>
                        <dd className="mono">{selectedRequest.id}</dd>
                        <dt>Duración</dt>
                        <dd className="tabular">{selectedRequest.durationMs} ms</dd>
                        <dt>Correlación</dt>
                        <dd className="mono">{selectedRequest.correlationId || "—"}</dd>
                        <dt>Timestamp</dt>
                        <dd className="mono">{selectedRequest.timestamp}</dd>
                      </dl>
                      <div className="code-block">
                        <div className="code-head">
                          <span>Cuerpo redactado</span>
                          <CopyButton text={formatBody(selectedRequest.body)} />
                        </div>
                        <pre>{formatBody(selectedRequest.body)}</pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {view === "transacciones" && (
              <div className="stack">
                <div className="section-head">
                  <div>
                    <h2 className="section-title">Transacciones ficticias</h2>
                    <p className="panel-desc">
                      Montos en centavos convertidos a USD. No son transacciones reales.
                    </p>
                  </div>
                </div>
                <div className="panel table-panel">
                  <p className="scroll-hint">Desliza para ver más columnas</p>
                  <div className="table-scroll">
                    <table className="wk-table">
                      <caption className="sr-only">
                        Transacciones simuladas con monto, estado, fecha y transiciones
                      </caption>
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th className="num">Monto USD</th>
                          <th>Estado</th>
                          <th>Fecha simulada</th>
                          <th>Transiciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.length === 0 && (
                          <tr>
                            <td colSpan={5}>
                              <div className="empty-inline">
                                No hay transacciones simuladas todavía.
                              </div>
                            </td>
                          </tr>
                        )}
                        {transactions.map((tx) => {
                          const expanded = expandedTxId === tx.id;
                          return (
                            <Fragment key={tx.id}>
                              <tr>
                                <td className="mono">
                                  {tx.id}
                                  {tx.idExterno && <span className="cell-sub">{tx.idExterno}</span>}
                                </td>
                                <td className="num tabular">
                                  ${(tx.amountCents / 100).toFixed(2)}
                                </td>
                                <td>
                                  <span
                                    className={
                                      TX_STATE_TONE[tx.state] ?? "wk-badge wk-badge-neutral"
                                    }
                                  >
                                    {TX_STATE_LABEL[tx.state] ?? tx.state}
                                  </span>
                                </td>
                                <td className="mono">{tx.createdAt}</td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    aria-expanded={expanded}
                                    onClick={() => setExpandedTxId(expanded ? null : tx.id)}
                                  >
                                    {expanded ? "Ocultar" : `Ver (${tx.history.length})`}
                                  </button>
                                </td>
                              </tr>
                              {expanded && (
                                <tr className="detail-row">
                                  <td colSpan={5}>
                                    <ol className="history-list">
                                      {tx.history.map((item) => (
                                        <li
                                          key={`${item.at}-${item.from ?? "start"}-${item.to}-${item.reason}`}
                                        >
                                          <span className="mono">
                                            {item.from ?? "—"} → {item.to}
                                          </span>
                                          <span className="history-reason">{item.reason}</span>
                                          <span className="mono history-at">{item.at}</span>
                                        </li>
                                      ))}
                                    </ol>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {view === "webhooks" && (
              <div className="stack">
                <div className="section-head">
                  <div>
                    <h2 className="section-title">Webhooks</h2>
                    <p className="panel-desc">
                      Entregas de prueba firmadas con <code>wompi_hash</code> (HMAC-SHA256).
                    </p>
                  </div>
                </div>
                <div className="panel table-panel">
                  <p className="scroll-hint">Desliza para ver más columnas</p>
                  <div className="table-scroll">
                    <table className="wk-table">
                      <caption className="sr-only">
                        Entregas de webhooks simuladas con estado, firma, intentos y destinatario
                      </caption>
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Transacción</th>
                          <th>Estado</th>
                          <th>Firma</th>
                          <th>Intentos</th>
                          <th>Destinatario</th>
                        </tr>
                      </thead>
                      <tbody>
                        {webhooks.length === 0 && (
                          <tr>
                            <td colSpan={6}>
                              <div className="empty-inline">No hay entregas registradas.</div>
                            </td>
                          </tr>
                        )}
                        {webhooks.map((wh) => (
                          <tr key={wh.id}>
                            <td className="mono">{wh.id}</td>
                            <td className="mono">{wh.transactionId}</td>
                            <td>
                              <span
                                className={
                                  WEBHOOK_STATUS_TONE[wh.status] ?? "wk-badge wk-badge-neutral"
                                }
                              >
                                {WEBHOOK_STATUS_LABEL[wh.status] ?? wh.status}
                              </span>
                              {(wh.responseStatus || wh.error) && (
                                <span className="cell-sub">
                                  {wh.responseStatus ? `HTTP ${wh.responseStatus}` : wh.error}
                                </span>
                              )}
                            </td>
                            <td>
                              {wh.signatureValid ? (
                                <span className="status-text status-text-success">
                                  <CheckCircleIcon size={14} />
                                  Válida
                                </span>
                              ) : (
                                <span className="status-text status-text-danger">
                                  <XCircleIcon size={14} />
                                  Inválida
                                </span>
                              )}
                            </td>
                            <td className="tabular">{wh.attempts}</td>
                            <td className="mono webhook-url" title={wh.url ?? undefined}>
                              {wh.url || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {view === "reloj" && (
              <div className="workspace workspace-split">
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title">Reloj virtual</h2>
                      <p className="panel-desc">
                        Avanza el reloj simulado para provocar expiraciones sin esperar tiempo real.
                        No altera el reloj del sistema.
                      </p>
                    </div>
                  </div>
                  <div className="clock-box">
                    <span className="stat-label">Hora simulada</span>
                    <code className="clock-value mono">{state?.clock ?? health.time}</code>
                    <span className="helper">Semilla {state?.seed ?? "—"}</span>
                  </div>
                  <div className="inline-actions">
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => void advanceClock(60_000)}
                    >
                      Avanzar 1 min
                    </button>
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => void advanceClock(900_000)}
                    >
                      Avanzar 15 min
                    </button>
                  </div>
                </div>

                <div className="panel danger-zone">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title">Reiniciar laboratorio</h2>
                      <p className="panel-desc">
                        Borra escenarios activos, enlaces, transacciones y registros. No se puede
                        deshacer.
                      </p>
                    </div>
                  </div>
                  {!confirmReset ? (
                    <button
                      className="btn btn-danger"
                      type="button"
                      onClick={() => void resetLab()}
                    >
                      <RotateCcwIcon size={14} />
                      Reiniciar laboratorio
                    </button>
                  ) : (
                    <div className="confirm-box" role="alert">
                      <p>
                        Se borrarán escenarios, enlaces, transacciones y registros simulados.
                        Confirma para continuar.
                      </p>
                      <div className="inline-actions">
                        <button
                          className="btn btn-danger"
                          type="button"
                          onClick={() => void resetLab()}
                        >
                          Confirmar reinicio
                        </button>
                        <button
                          className="btn btn-secondary"
                          type="button"
                          onClick={() => setConfirmReset(false)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
