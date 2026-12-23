import { verifyWebhookSignature } from "@wompikit/webhooks";
import type { ActiveScenario, ScenarioInput, ScenarioName } from "./contracts.js";
import {
  LAB_DEFAULT_WEBHOOK_SECRET,
  type LabConfig,
  type LabEmulator,
  type RunningEmulator,
  startEmulator,
} from "./emulator.js";
import type { LabRequestRecord, LabTransaction, LabWebhookMode, WebhookDelivery } from "./state.js";

export interface TestLab extends RunningEmulator {
  /** Direct reference to the in-process emulator (same process, no HTTP admin calls). */
  lab: LabEmulator;
  /** Secret used to sign lab webhooks (fake, lab-only). */
  webhookSecret: string;
  /** Admin token, when configured. */
  adminToken: string | undefined;
  setScenario(
    input: ScenarioInput | ScenarioName,
    overrides?: Partial<Omit<ScenarioInput, "scenario">>
  ): ActiveScenario;
  clearScenario(): void;
  getRequests(): LabRequestRecord[];
  getTransactions(): LabTransaction[];
  getWebhooks(): WebhookDelivery[];
  getStateSnapshot(): ReturnType<LabEmulator["getStateSnapshot"]>;
  findTransaction(id: string): LabTransaction | undefined;
  advanceTransaction(
    id: string,
    to: "pending" | "approved" | "declined" | "expired",
    reason?: string
  ): LabTransaction;
  advanceClock(ms: number): { clock: string; expired: string[] };
  seedTransactions(input: {
    count: number;
    amount: number;
    result: "approved" | "declined" | "pending";
  }): LabTransaction[];
  deliverWebhook(
    transactionId: string,
    options?: {
      result?: "ExitosaAprobada" | "ExitosaDeclinada" | "Fallida" | "Pendiente";
      url?: string;
      synthetic?: boolean;
      mode?: LabWebhookMode;
    }
  ): Promise<WebhookDelivery[]>;
  waitForWebhooks(options?: {
    count?: number;
    timeoutMs?: number;
    predicate?: (delivery: WebhookDelivery) => boolean;
  }): Promise<WebhookDelivery[]>;
}

/**
 * Starts an Integration Lab on ephemeral loopback ports for tests. All state is
 * local and deterministic; nothing contacts Wompi or the internet.
 */
export async function startTestLab(config: LabConfig = {}): Promise<TestLab> {
  const merged: LabConfig = {
    ...config,
    restPort: config.restPort ?? 0,
    authPort: config.authPort ?? 0,
    host: config.host ?? "127.0.0.1",
  };
  const running = await startEmulator(merged);
  const lab = running.emulator;

  const testLab: TestLab = {
    ...running,
    lab,
    webhookSecret: lab.config.webhookSecret,
    adminToken: lab.config.adminToken,
    setScenario(input, overrides = {}) {
      const scenarioInput: ScenarioInput =
        typeof input === "string" ? { scenario: input, ...overrides } : { ...input, ...overrides };
      return lab.setScenario(scenarioInput);
    },
    clearScenario() {
      lab.clearScenario();
    },
    getRequests() {
      return lab.getRequests();
    },
    getTransactions() {
      return lab.getTransactions();
    },
    getWebhooks() {
      return lab.getWebhooks();
    },
    getStateSnapshot() {
      return lab.getStateSnapshot();
    },
    findTransaction(id) {
      return lab.findTransaction(id);
    },
    advanceTransaction(id, to, reason) {
      return lab.advanceTransaction(id, to, reason);
    },
    advanceClock(ms) {
      return lab.advanceClock(ms);
    },
    seedTransactions(input) {
      return lab.seedTransactions(input);
    },
    deliverWebhook(transactionId, options = {}) {
      return lab.deliverWebhook(transactionId, options);
    },
    waitForWebhooks(options = {}) {
      return waitForWebhooks(lab, options);
    },
  };

  return testLab;
}

async function waitForWebhooks(
  lab: LabEmulator,
  options: {
    count?: number;
    timeoutMs?: number;
    predicate?: (delivery: WebhookDelivery) => boolean;
  }
): Promise<WebhookDelivery[]> {
  const count = options.count ?? 1;
  const timeoutMs = options.timeoutMs ?? 3000;
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const matching = lab
      .getWebhooks()
      .filter((delivery) => (options.predicate ? options.predicate(delivery) : true));
    const settled = matching.filter((delivery) => delivery.status !== "pending");
    if (settled.length >= count) {
      return matching;
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `Timed out waiting for ${count} webhook delivery(ies); observed ${settled.length} settled.`
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

export interface VerifyLabWebhookInput {
  payload: string;
  signature: string;
  secret?: string | undefined;
  tolerance?: number | undefined;
}

/**
 * Verifies a lab webhook using the official WompiKit verifier. Pass the raw
 * body exactly as received (do not pre-parse it) and the `wompi_hash` header.
 * `secret` defaults to the lab's fake webhook secret; `tolerance` defaults to
 * the WompiKit default (300 seconds).
 */
export function verifyLabWebhook(input: VerifyLabWebhookInput) {
  return verifyWebhookSignature({
    payload: input.payload,
    signature: input.signature,
    secret: input.secret ?? LAB_DEFAULT_WEBHOOK_SECRET,
    tolerance: input.tolerance,
  });
}
