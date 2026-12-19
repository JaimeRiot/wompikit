import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // Test-only secrets: the API now fails fast without a strong JWT secret
    // and a valid AES-256-GCM key (see src/utils/auth.ts and src/utils/encryption.ts).
    env: {
      JWT_SECRET: "test-jwt-secret-with-at-least-32-characters",
      WOMPIKIT_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      PORTAL_SECRET: "test-portal-secret-with-at-least-32-characters",
    },
  },
});
