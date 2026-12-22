import type { WompiOAuthTokenResponse } from "@wompikit/types";
import { WompiError } from "./errors.js";

export interface AuthManagerConfig {
  clientId: string;
  clientSecret: string;
  authUrl: string;
  audience?: string | undefined;
  fetchFn?: typeof fetch | undefined;
}

/**
 * Thread-safe OAuth2 Client Credentials token manager.
 * Implements in-memory caching, proactive 60s expiration renewal,
 * and a single-flight promise mutex to eliminate thundering herd requests.
 */
export class AuthManager {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly authUrl: string;
  private readonly audience: string;
  private readonly fetchFn: typeof fetch;

  private cachedToken: string | null = null;
  private expiresAt = 0;
  private tokenPromise: Promise<string> | null = null;

  constructor(config: AuthManagerConfig) {
    if (!config.clientId || !config.clientSecret) {
      throw WompiError.validation(
        "Missing required OAuth credentials: clientId and clientSecret are mandatory."
      );
    }
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    // Trim trailing slashes without a regex to avoid polynomial ReDoS warnings.
    let authUrl = config.authUrl;
    while (authUrl.endsWith("/")) {
      authUrl = authUrl.slice(0, -1);
    }
    this.authUrl = authUrl;
    this.audience = config.audience ?? "wompi_api";
    this.fetchFn = config.fetchFn ?? globalThis.fetch.bind(globalThis);
  }

  /**
   * Retrieves a valid access token. Reuses cached token if valid.
   * If a fetch is currently in flight, concurrent calls await the same promise.
   */
  async getAccessToken(): Promise<string> {
    const now = Date.now();
    // Use cached token if it has at least 60 seconds of validity remaining
    if (this.cachedToken && now < this.expiresAt - 60000) {
      return this.cachedToken;
    }

    // Single-flight promise mutex: deduplicate concurrent token requests
    if (this.tokenPromise) {
      return this.tokenPromise;
    }

    this.tokenPromise = this.requestNewToken().finally(() => {
      this.tokenPromise = null;
    });

    return this.tokenPromise;
  }

  /**
   * Clears in-memory token cache. Call when a 401 Unauthorized is encountered.
   */
  invalidateToken(): void {
    this.cachedToken = null;
    this.expiresAt = 0;
  }

  private async requestNewToken(): Promise<string> {
    const tokenEndpoint = `${this.authUrl}/connect/token`;

    const bodyParams = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: this.clientId,
      client_secret: this.clientSecret,
      audience: this.audience,
    });

    let res: Response;
    try {
      res = await this.fetchFn(tokenEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: bodyParams.toString(),
      });
    } catch (err) {
      throw WompiError.network(`Failed to reach Wompi OAuth service at ${tokenEndpoint}`, err);
    }

    if (!res.ok) {
      const errorBody = await res.text().catch(() => "");
      throw WompiError.authFailed(
        `OAuth token endpoint returned HTTP ${res.status}: ${errorBody}`,
        undefined,
        res.status
      );
    }

    let data: WompiOAuthTokenResponse;
    try {
      data = (await res.json()) as WompiOAuthTokenResponse;
    } catch (err) {
      throw WompiError.authFailed("Invalid JSON received from Wompi OAuth token endpoint", err);
    }

    if (!data.access_token || typeof data.expires_in !== "number") {
      throw WompiError.authFailed(
        "Malformed OAuth response: access_token or expires_in is missing"
      );
    }

    this.cachedToken = data.access_token;
    // Calculate expiration timestamp in ms (expires_in is in seconds)
    this.expiresAt = Date.now() + data.expires_in * 1000;

    return this.cachedToken;
  }
}
