import Database, { type Database as BetterSqliteDatabase } from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";

export type { BetterSqliteDatabase };

export interface WompikitDatabaseInstance {
  sqlite: BetterSqliteDatabase;
  db: BetterSQLite3Database<typeof schema>;
}

export function createDatabase(
  dbPath = process.env.DATABASE_PATH || ":memory:"
): WompikitDatabaseInstance {
  if (!process.env.DATABASE_PATH && process.env.NODE_ENV !== "test") {
    console.warn(
      "[WompiKit API] WARNING: DATABASE_PATH is not set — using an in-memory SQLite database. " +
        "All data (tenants, credentials, subscriptions) will be lost on restart. " +
        "Set DATABASE_PATH to a persistent file path for any real deployment."
    );
  }

  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  // Create tables if they do not exist
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wompi_credentials (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      region TEXT NOT NULL DEFAULT 'sv',
      app_id TEXT NOT NULL,
      api_key TEXT NOT NULL,
      secret_key TEXT NOT NULL,
      environment TEXT NOT NULL DEFAULT 'sandbox',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      scopes TEXT NOT NULL DEFAULT 'all',
      last_used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhooks_config (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      secret TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      events_subscribed TEXT NOT NULL DEFAULT '*',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_deliveries (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      webhook_id TEXT NOT NULL REFERENCES webhooks_config(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_body TEXT,
      duration_ms INTEGER NOT NULL,
      success INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const db = drizzle(sqlite, { schema });

  ensureCredentialUniqueness(sqlite);

  return { db, sqlite };
}

/**
 * Enforces UNIQUE(tenant_id, region) on wompi_credentials.
 *
 * The constraint is created as a named unique index (the same one declared in
 * db/schema.ts) so it exists for both fresh and pre-existing databases:
 * `CREATE TABLE IF NOT EXISTS` never touches an existing table.
 *
 * Creating the index is additive (it never modifies or deletes rows) but it
 * fails when a legacy database already holds duplicate credentials. In that
 * case nothing is changed: the failure is reported so the operator can review
 * the duplicates and run
 * `apps/api/migrations/0001_wompi_credentials_unique_tenant_region.sql`,
 * which rebuilds the table keeping the most recently updated row per region.
 */
function ensureCredentialUniqueness(sqlite: BetterSqliteDatabase): void {
  try {
    sqlite.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS wompi_credentials_tenant_region_unique " +
        "ON wompi_credentials (tenant_id, region);"
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const hint =
      "Duplicate credential rows must be resolved before saving credentials: review apps/api/migrations/0001_wompi_credentials_unique_tenant_region.sql.";
    console.error(
      `[WompiKit API] Could not enforce UNIQUE(tenant_id, region) on wompi_credentials: ${message}. ${hint}`
    );
  }
}

// Global default instance
const defaultInstance = createDatabase();
export const db: BetterSQLite3Database<typeof schema> = defaultInstance.db;
export const sqlite: BetterSqliteDatabase = defaultInstance.sqlite;
export type AppDatabase = typeof db;
