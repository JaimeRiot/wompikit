import type { WompiRegion } from "./common.js";

/**
 * Configuration options required to authenticate against Wompi's OAuth2 service.
 */
export interface WompiAuthConfig {
  clientId: string;
  clientSecret: string;
  audience?: string;
  region?: WompiRegion;
  baseUrl?: string;
}

/**
 * Response returned by Wompi's connect/token endpoint.
 */
export interface WompiOAuthTokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
  scope?: string;
}
