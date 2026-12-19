---
"@wompikit/core": minor
---

Custom endpoint configuration no longer breaks OAuth:

- New `apiBaseUrl` and `authBaseUrl` client options (and matching `getRegionEndpoints(region, baseUrl, { apiBaseUrl, authBaseUrl })` overrides) let you point the REST API at a proxy/mock while token requests keep hitting the region's auth server. Previously `baseUrl` replaced **both** endpoints, so any API-only override silently sent `client_id`/`client_secret` to the wrong host.
- `baseUrl` keeps its historical behavior (overrides both endpoints) for backwards compatibility; explicit per-endpoint options win over it.
- Custom endpoints are validated: `https:` URLs are accepted, `http:` is only accepted for loopback (`localhost`, `127.0.0.1`, `[::1]`) development servers, and anything else emits a `console.warn` (`isSecureEndpointUrl()` is exported for reuse).
- (Minor bump: additive options; `baseUrl` behavior unchanged.)
