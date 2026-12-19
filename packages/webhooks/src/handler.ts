import type { ParsedWebhookEvent } from "@wompikit/types";
import type { WebhookError } from "./errors.js";
import { parseWebhook } from "./parse.js";
import { verifyWebhookSignature } from "./verify.js";

export type EventHandler<T extends ParsedWebhookEvent["type"]> = (
  event: Extract<ParsedWebhookEvent, { type: T }>
) => Promise<void> | void;

export interface WebhookHandler {
  on<T extends ParsedWebhookEvent["type"]>(event: T, handler: EventHandler<T>): void;
  handle(payload: string, signature: string): Promise<ParsedWebhookEvent>;
}

export interface WebhookHandlerConfig {
  secret: string;
  tolerance?: number | undefined;
  onError?: ((err: WebhookError) => void) | undefined;
}

export function createWebhookHandler(config: WebhookHandlerConfig): WebhookHandler {
  // biome-ignore lint/suspicious/noExplicitAny: event handler registry uses any internally for generic routing
  const handlers = new Map<string, EventHandler<any>[]>();

  return {
    on<T extends ParsedWebhookEvent["type"]>(event: T, handler: EventHandler<T>): void {
      const existing = handlers.get(event) ?? [];
      existing.push(handler);
      handlers.set(event, existing);
    },

    async handle(payload: string, signature: string): Promise<ParsedWebhookEvent> {
      try {
        const verified = verifyWebhookSignature({
          payload,
          signature,
          secret: config.secret,
          tolerance: config.tolerance,
        });

        const parsed = parseWebhook(verified);
        const registered = handlers.get(parsed.type) ?? [];

        for (const fn of registered) {
          await fn(parsed);
        }

        return parsed;
      } catch (err) {
        if (config.onError) {
          config.onError(err as WebhookError);
        }
        throw err;
      }
    },
  };
}
