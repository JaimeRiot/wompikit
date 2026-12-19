import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { prettyJSON } from "hono/pretty-json";
import { requestBodyLimit } from "./middleware/request-limits.js";
import { analyticsRouter } from "./routes/analytics.js";
import { apiKeysRouter } from "./routes/api-keys.js";
import { authRouter } from "./routes/auth.js";
import { billingRouter } from "./routes/billing.js";
import { credentialsRouter } from "./routes/credentials.js";
import { paymentLinksRouter } from "./routes/payment-links.js";
import { transactionsRouter } from "./routes/transactions.js";
import { webhooksRouter } from "./routes/webhooks.js";

/**
 * CORS allowlist.
 *
 * With CORS_ALLOWED_ORIGINS set (comma-separated), only those exact origins
 * receive Access-Control-Allow-Origin. Without it, only local development
 * origins are allowed; production deployments must configure the variable
 * explicitly instead of relying on a wildcard.
 */
function resolveAllowedOrigin(origin: string): string | undefined {
  if (!origin) return undefined; // non-browser request (curl, server-to-server)

  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  if (configured.length > 0) {
    return configured.includes(origin) ? origin : undefined;
  }

  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin) ? origin : undefined;
}

export function createApp() {
  const app = new Hono();

  // Global Middlewares
  app.use("*", requestBodyLimit());
  app.use("*", cors({ origin: (origin) => resolveAllowedOrigin(origin) }));
  app.use("*", prettyJSON());
  if (process.env.NODE_ENV !== "test") {
    app.use("*", logger());
  }

  // Health check & Root
  app.get("/health", (c) => {
    return c.json({
      status: "healthy",
      service: "wompikit-cloud-api",
      version: "0.1.0",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/v1", (c) => {
    return c.json({
      name: "WompiKit Cloud API",
      version: "v1",
      docs: "https://wompikit.dev",
      endpoints: [
        "/v1/auth",
        "/v1/credentials",
        "/v1/api-keys",
        "/v1/payment-links",
        "/v1/transactions",
        "/v1/billing",
        "/v1/analytics",
        "/v1/webhooks",
      ],
    });
  });

  // Mount Feature Routers
  app.route("/v1/auth", authRouter);
  app.route("/v1/credentials", credentialsRouter);
  app.route("/v1/api-keys", apiKeysRouter);
  app.route("/v1/payment-links", paymentLinksRouter);
  app.route("/v1/transactions", transactionsRouter);
  app.route("/v1/billing", billingRouter);
  app.route("/v1/analytics", analyticsRouter);
  app.route("/v1/webhooks", webhooksRouter);

  // Global Error Handler: log the real error internally, never leak it to clients.
  app.onError((err, c) => {
    console.error("[API Error]", err);
    return c.json({ success: false, error: "Internal Server Error" }, 500);
  });

  return app;
}

export const app = createApp();
