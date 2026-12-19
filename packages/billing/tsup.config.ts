import { defineConfig } from "tsup";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/adapters/memory.ts",
    "src/adapters/sqlite.ts",
    "src/adapters/postgres.ts",
  ],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: "es2022",
  external: ["@wompikit/core", "@wompikit/types", "@wompikit/webhooks", "better-sqlite3", "pg"],
});
