import type { WompiRegion } from "@wompikit/types";
import { AuthManager } from "./auth.js";
import type { WompiError } from "./errors.js";
import { HttpClient, type RetryConfig } from "./http.js";
import { getRegionEndpoints } from "./regions.js";
import { AccountResource } from "./resources/account.js";
import { BitcoinResource } from "./resources/bitcoin.js";
import { BusinessResource } from "./resources/business.js";
import { IsoRegionsResource } from "./resources/iso-regions.js";
import { MposResource } from "./resources/mpos.js";
import { PaymentLinksResource } from "./resources/payment-links.js";
import { QrResource } from "./resources/qr.js";
import { QuickPayResource } from "./resources/quick-pay.js";
import { ReceiptsResource } from "./resources/receipts.js";
import { RecurringResource } from "./resources/recurring.js";
import { StatisticsResource } from "./resources/stats.js";
import { TapOnPhoneResource } from "./resources/tap-on-phone.js";
import { TokenizationResource } from "./resources/tokenization.js";
import { TransactionsResource } from "./resources/transactions.js";

/**
 * Configuration for {@link WompiClient}.
 *
 * There is no sandbox host: every region is served by its single production
 * API (e.g. `https://api.wompi.sv`) and "development mode" is a per-business
 * toggle configured in the merchant panel (`https://panel.wompi.sv`), not a
 * client-side switch. Development and production traffic therefore share the
 * same endpoints and credentials; the responses tell you which mode produced
 * them through Wompi's own flags (`esReal` on transactions, `estaProductivo`
 * on aplicativos and payment links).
 *
 * To detect development mode, read those flags from a real response, e.g.
 * `await client.business.get()` (`estaProductivo === false`) or
 * `await client.account.get()`, instead of configuring a local flag.
 */
export interface WompiClientConfig {
  clientId: string;
  clientSecret: string;
  /**
   * Wompi region. Defaults to `sv`.
   *
   * Only `sv` is reachable: the Guatemalan and Panamanian OAuth hosts do not
   * resolve in DNS, so the client throws `WOMPIKIT_CONFIG_INVALID` for `gt`/`pa`
   * unless both {@link apiBaseUrl} and {@link authBaseUrl} are provided.
   */
  region?: WompiRegion | undefined;
  audience?: string | undefined;
  /**
   * Custom base URL applied to BOTH the REST API and the OAuth2 auth server.
   *
   * Kept for backwards compatibility. Since it also replaces the auth server,
   * pointing it at an API proxy breaks OAuth token requests; prefer
   * {@link WompiClientConfig.apiBaseUrl} and/or
   * {@link WompiClientConfig.authBaseUrl} when only one endpoint should change.
   *
   * Must be `https:` (or `http://localhost` for local development); other URLs
   * trigger a `console.warn`.
   */
  baseUrl?: string | undefined;
  /**
   * Base URL for the REST API only (proxy, mock server, regional gateway).
   * Takes precedence over {@link WompiClientConfig.baseUrl} for API calls while
   * leaving OAuth against the region's `id.wompi.<region>` host untouched.
   *
   * Must be `https:` (or `http://localhost` for local development); other URLs
   * trigger a `console.warn`.
   */
  apiBaseUrl?: string | undefined;
  /**
   * Base URL for the OAuth2 auth server only. Takes precedence over
   * {@link WompiClientConfig.baseUrl} for token requests.
   *
   * Must be `https:` (or `http://localhost` for local development); other URLs
   * trigger a `console.warn`.
   */
  authBaseUrl?: string | undefined;
  retry?: Partial<RetryConfig> | undefined;
  timeoutMs?: number | undefined;
  fetch?: typeof fetch | undefined;
  onRequest?: ((req: Request) => void) | undefined;
  onResponse?: ((res: Response) => void) | undefined;
  onError?: ((err: WompiError) => void) | undefined;
}

/**
 * Main client for interacting with the Wompi Central America REST API.
 */
export class WompiClient {
  readonly paymentLinks: PaymentLinksResource;
  readonly recurring: RecurringResource;
  readonly transactions: TransactionsResource;
  readonly tokenization: TokenizationResource;
  readonly qr: QrResource;
  readonly bitcoin: BitcoinResource;
  readonly quickPay: QuickPayResource;
  readonly account: AccountResource;
  readonly business: BusinessResource;
  readonly tapOnPhone: TapOnPhoneResource;
  readonly mpos: MposResource;
  readonly statistics: StatisticsResource;
  readonly receipts: ReceiptsResource;
  readonly regions: IsoRegionsResource;

  readonly authManager: AuthManager;
  readonly httpClient: HttpClient;

  constructor(config: WompiClientConfig) {
    const region = config.region ?? "sv";
    const endpoints = getRegionEndpoints(region, config.baseUrl, {
      apiBaseUrl: config.apiBaseUrl,
      authBaseUrl: config.authBaseUrl,
    });

    this.authManager = new AuthManager({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      authUrl: endpoints.authUrl,
      audience: config.audience ?? "wompi_api",
      fetchFn: config.fetch,
    });

    this.httpClient = new HttpClient({
      baseUrl: endpoints.apiUrl,
      authManager: this.authManager,
      timeoutMs: config.timeoutMs,
      retry: config.retry,
      fetchFn: config.fetch,
      onRequest: config.onRequest,
      onResponse: config.onResponse,
      onError: config.onError,
    });

    this.paymentLinks = new PaymentLinksResource(this.httpClient);
    this.recurring = new RecurringResource(this.httpClient);
    this.transactions = new TransactionsResource(this.httpClient);
    this.tokenization = new TokenizationResource(this.httpClient);
    this.qr = new QrResource(this.httpClient);
    this.bitcoin = new BitcoinResource(this.httpClient);
    this.quickPay = new QuickPayResource(this.httpClient);
    this.account = new AccountResource(this.httpClient);
    this.business = new BusinessResource(this.httpClient);
    this.tapOnPhone = new TapOnPhoneResource(this.httpClient);
    this.mpos = new MposResource(this.httpClient);
    this.statistics = new StatisticsResource(this.httpClient);
    this.receipts = new ReceiptsResource(this.httpClient);
    this.regions = new IsoRegionsResource(this.httpClient);
  }
}

export function createWompiClient(config: WompiClientConfig): WompiClient {
  return new WompiClient(config);
}
