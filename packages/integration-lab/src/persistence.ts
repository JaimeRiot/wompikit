import type { LabStateData, StatePersistence } from "./state.js";

interface SqliteStatement {
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

type SqliteConstructor = new (path: string) => SqliteDatabase;

/**
 * Optional SQLite persistence for the lab. The whole state is stored as a JSON
 * snapshot in a single row, which is enough for local development while
 * keeping the in-memory store as the default.
 */
export async function createSqlitePersistence(dbPath: string): Promise<StatePersistence> {
  let Database: SqliteConstructor;
  try {
    const mod = (await import("better-sqlite3")) as unknown as {
      default?: SqliteConstructor;
    };
    Database = mod.default ?? (mod as unknown as SqliteConstructor);
  } catch (err) {
    throw new Error(
      `SQLite persistence requested but "better-sqlite3" is not available: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  const db = new Database(dbPath);
  db.exec(
    "CREATE TABLE IF NOT EXISTS lab_state (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL)"
  );

  const loadStatement = db.prepare("SELECT json FROM lab_state WHERE id = 1");
  const saveStatement = db.prepare(
    "INSERT INTO lab_state (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json"
  );

  return {
    load(): LabStateData | null {
      const row = loadStatement.get() as { json: string } | undefined;
      if (!row) return null;
      return JSON.parse(row.json) as LabStateData;
    },
    save(data: LabStateData): void {
      saveStatement.run(JSON.stringify(data));
    },
    close(): void {
      db.close();
    },
  };
}
