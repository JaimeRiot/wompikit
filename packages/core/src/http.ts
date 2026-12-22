import type { RequestOptions } from "@wompikit/types";
import { nanoid } from "nanoid";
import type { AuthManager } from "./auth.js";
import { WompiError } from "./errors.js";

/**
 * HTTP verbs the client can issue. Methods outside `GET` are treated as
 * non-idempotent writes and are never retried by default.
 */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RetryConfig {
  maxAttempts: number;
  baseMs: number;
  maxMs: number;
  retryableStatusCodes: number[];
  /**
   * HTTP methods eligible for automatic retries. Defaults to `["GET"]`.
   *
   * Wompi implements no server-side idempotency (it ignores the
   * `Idempotency-Key` header), so retrying a write can duplicate it: a timed-out
   * `POST /Tokenizacion` still creates the token server-side, and the retry
   * creates a second one. Mutations are therefore attempted exactly once.
   *
   * Only widen this list for endpoints you know are safe to repeat (or when you
   * reconcile the outcome afterwards).
   */
  retryableMethods: HttpMethod[];
}

export interface HttpClientConfig {
  baseUrl: string;
  authManager: AuthManager;
  /**
   * Per-attempt timeout in milliseconds. Defaults to `60000` (60s) because some
   * Wompi endpoints are slow: `POST /Tokenizacion` has been observed taking
   * ~31s. The limit covers the whole attempt, including reading the response
   * body, so a server that sends headers and then stalls the body cannot hang
   * the request indefinitely. A timed-out write is never retried (see
   * {@link RetryConfig.retryableMethods}), so the request may still complete
   * server-side after the timeout: reconcile with a read before retrying
   * manually.
   */
  timeoutMs?: number | undefined;
  retry?: Partial<RetryConfig> | undefined;
  fetchFn?: typeof fetch | undefined;
  onRequest?: ((req: Request) => void) | undefined;
  onResponse?: ((res: Response) => void) | undefined;
  onError?: ((err: WompiError) => void) | undefined;
}

const DEFAULT_TIMEOUT_MS = 60000;

/**
 * Drops `undefined`/`null` entries from a query object.
 *
 * The HTTP layer already skips empty values when building the URL, but keeping
 * them out of the object makes the resulting request (and its assertions in
 * tests) show only the filters that were actually sent.
 */
export function compactQuery(
  input: Record<string, string | number | boolean | undefined | null>
): Record<string, string | number | boolean> | undefined {
  const entries = Object.entries(input).filter(
    ([, value]) => value !== undefined && value !== null
  ) as [string, string | number | boolean][];
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  baseMs: 500,
  maxMs: 5000,
  retryableStatusCodes: [429, 500, 502, 503, 504],
  retryableMethods: ["GET"],
};

export class HttpClient {
  private readonly baseUrl: string;
  private readonly authManager: AuthManager;
  private readonly timeoutMs: number;
  private readonly retryConfig: RetryConfig;
  private readonly fetchFn: typeof fetch;
  private readonly onRequestHook?: ((req: Request) => void) | undefined;
  private readonly onResponseHook?: ((res: Response) => void) | undefined;
  private readonly onErrorHook?: ((err: WompiError) => void) | undefined;

  constructor(config: HttpClientConfig) {
    // Trim trailing slashes without a regex to avoid polynomial ReDoS warnings.
    let baseUrl = config.baseUrl;
    while (baseUrl.endsWith("/")) {
      baseUrl = baseUrl.slice(0, -1);
    }
    this.baseUrl = baseUrl;
    this.authManager = config.authManager;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.retryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      ...config.retry,
    };
    this.fetchFn = config.fetchFn ?? globalThis.fetch.bind(globalThis);
    this.onRequestHook = config.onRequest;
    this.onResponseHook = config.onResponse;
    this.onErrorHook = config.onError;
  }

  async request<T>(
    method: HttpMethod,
    path: string,
    options: {
      body?: unknown;
      query?: Record<string, string | number | boolean | undefined | null> | undefined;
      options?: RequestOptions | undefined;
    } = {}
  ): Promise<T> {
    const { body, query, options: reqOpts } = options;

    const url = new URL(`${this.baseUrl}/${path.replace(/^\/+/, "")}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value));
        }
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...reqOpts?.headers,
    };

    let serializedBody: string | FormData | undefined;
    if (body !== undefined) {
      if (body instanceof FormData) {
        // Leave Content-Type unset so fetch adds the multipart boundary.
        serializedBody = body;
      } else {
        headers["Content-Type"] = "application/json";
        serializedBody = JSON.stringify(body);
      }
    }

    // Auto-inject Idempotency-Key on mutation operations if not provided
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      headers["Idempotency-Key"] = reqOpts?.idempotencyKey ?? `wompi_${nanoid(21)}`;
    }

    const externalSignal = reqOpts?.signal;
    let attempt = 0;
    let hadTokenRefreshRetry = false;

    while (attempt < this.retryConfig.maxAttempts) {
      attempt++;

      // An already-aborted signal must reject without sending anything.
      this.assertNotAborted(externalSignal, method, url.pathname, attempt);

      const token = await this.authManager.getAccessToken();
      headers.Authorization = `Bearer ${token}`;

      // The token request may await; the caller can abort during that window.
      // No await separates this check from the listener registration below.
      this.assertNotAborted(externalSignal, method, url.pathname, attempt);

      const controller = new AbortController();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, this.timeoutMs);

      // Link the external signal for the whole attempt (headers and body) and
      // always unlink it in the `finally` below so reused signals do not
      // accumulate listeners across requests or retries.
      const abortFromCaller = () => controller.abort(externalSignal?.reason);
      externalSignal?.addEventListener("abort", abortFromCaller, { once: true });

      let retry: "none" | "immediate" | "backoff" = "none";
      let completed = false;
      let result: T | undefined;

      try {
        const requestInit: RequestInit = {
          method,
          headers,
          signal: controller.signal,
        };
        if (serializedBody !== undefined) {
          requestInit.body = serializedBody;
        }

        const rawReq = new Request(url.toString(), requestInit);

        this.onRequestHook?.(rawReq);
        const res = await this.fetchFn(rawReq);
        this.onResponseHook?.(res);

        // Handle 401 Unauthorized by invalidating token and retrying once
        if (res.status === 401 && !hadTokenRefreshRetry) {
          hadTokenRefreshRetry = true;
          this.authManager.invalidateToken();
          retry = "immediate";
        } else if (
          // Handle retryable status codes (5xx, 429) for retryable methods only
          this.retryConfig.retryableStatusCodes.includes(res.status) &&
          this.isRetryableMethod(method) &&
          attempt < this.retryConfig.maxAttempts
        ) {
          retry = "backoff";
        } else if (!res.ok) {
          // If response is not ok (non-retryable 4xx or final failed retry)
          let errorData: unknown;
          try {
            errorData = await res.json();
          } catch (jsonErr: unknown) {
            if (controller.signal.aborted) {
              throw jsonErr;
            }
            try {
              errorData = await res.text();
            } catch (textErr: unknown) {
              if (controller.signal.aborted) {
                throw textErr;
              }
              errorData = "";
            }
          }

          const wompiError = WompiError.fromHttpResponse(res.status, errorData);
          this.onErrorHook?.(wompiError);
          throw wompiError;
        } else if (res.status === 204) {
          // Empty response body (e.g., 204 No Content)
          result = undefined as unknown as T;
          completed = true;
        } else {
          try {
            result = (await res.json()) as T;
            completed = true;
          } catch (parseErr: unknown) {
            // A timeout or caller abort that interrupts the body read is a
            // network failure, not a malformed JSON response.
            if (controller.signal.aborted) {
              throw parseErr;
            }
            const err = new WompiError({
              code: "WOMPIKIT_SERVER_ERROR",
              statusCode: res.status,
              retriable: false,
              message: "Failed to parse JSON response from Wompi API",
              cause: parseErr,
            });
            this.onErrorHook?.(err);
            throw err;
          }
        }
      } catch (attemptErr: unknown) {
        if (attemptErr instanceof WompiError) {
          throw attemptErr;
        }

        const abortedByCaller = externalSignal?.aborted === true;
        const isLastAttempt = attempt >= this.retryConfig.maxAttempts;
        const canRetry = this.isRetryableMethod(method) && !abortedByCaller && !isLastAttempt;
        if (!canRetry) {
          const err = WompiError.network(
            this.networkErrorMessage(method, url.pathname, attempt, {
              timedOut,
              abortedByCaller,
            }),
            attemptErr
          );
          this.onErrorHook?.(err);
          throw err;
        }
        retry = "backoff";
      } finally {
        // The timer and the external listener cover both phases of the
        // attempt: receiving headers and reading the body.
        clearTimeout(timeoutId);
        externalSignal?.removeEventListener("abort", abortFromCaller);
      }

      if (completed) {
        return result as T;
      }
      if (retry === "backoff") {
        await this.delayBackoff(attempt);
      } else if (retry !== "immediate") {
        // Defensive: every attempt completes, schedules a retry, or throws.
        break;
      }
    }

    throw WompiError.network(`Max retry attempts reached for ${method} ${path}`);
  }

  private assertNotAborted(
    signal: AbortSignal | undefined,
    method: HttpMethod,
    path: string,
    attempt: number
  ): void {
    if (!signal?.aborted) {
      return;
    }
    const err = WompiError.network(
      this.networkErrorMessage(method, path, attempt, {
        timedOut: false,
        abortedByCaller: true,
      }),
      signal.reason
    );
    this.onErrorHook?.(err);
    throw err;
  }

  private isRetryableMethod(method: HttpMethod): boolean {
    return this.retryConfig.retryableMethods.includes(method);
  }

  private networkErrorMessage(
    method: HttpMethod,
    path: string,
    attempt: number,
    context: { timedOut: boolean; abortedByCaller: boolean }
  ): string {
    const target = `${method} ${path}`;
    if (context.abortedByCaller) {
      return `Request aborted by the caller: ${target}`;
    }
    if (context.timedOut) {
      return `Request timed out after ${this.timeoutMs}ms calling ${target} (attempt ${attempt}). Wompi may still have processed it server-side, so verify with a read before retrying`;
    }
    return `Network error calling ${target} after ${attempt} attempt(s)`;
  }

  private async delayBackoff(attempt: number): Promise<void> {
    const delay = Math.min(this.retryConfig.baseMs * 2 ** (attempt - 1), this.retryConfig.maxMs);
    // Add 10% jitter
    const jitter = delay * 0.1 * Math.random();
    await new Promise((resolve) => setTimeout(resolve, delay + jitter));
  }
}
