import { serve } from "@hono/node-server";
import { app } from "./app.js";
import { getJwtSecret } from "./utils/auth.js";
import { getEncryptionKey } from "./utils/encryption.js";
import { getPortalSecret } from "./utils/portal.js";

const port = Number(process.env.PORT) || 4000;

// Fail fast at boot: the API cannot sign sessions without a strong JWT secret,
// cannot store merchant credentials without a valid AES-256-GCM key, and must
// never sign customer-portal sessions with a default/well-known secret.
try {
  getJwtSecret();
  getEncryptionKey();
  getPortalSecret();
} catch (err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[WompiKit API] Configuration error: ${message}`);
  process.exit(1);
}

console.log(`[WompiKit API] Starting on http://localhost:${port}`);
serve({
  fetch: app.fetch,
  port,
});
