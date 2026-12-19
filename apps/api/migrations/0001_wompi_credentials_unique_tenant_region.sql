-- 0001_wompi_credentials_unique_tenant_region.sql
--
-- PREPARED MIGRATION — NOT APPLIED AUTOMATICALLY. Run it by hand.
--
-- Why: wompi_credentials historically had no UNIQUE(tenant_id, region), so two
-- concurrent POST /v1/credentials could leave two active rows for the same
-- tenant and region. The API now relies on that uniqueness for its atomic
-- upsert, and it creates the index itself at boot when the table has no
-- duplicates. When duplicates DO exist, the boot-time index creation fails
-- (it is reported in the logs) and this migration is the way to fix it.
--
-- Safety: nothing is deleted. The old table is kept as
-- wompi_credentials_dup_backup_20261012 so every duplicate row can still be
-- inspected (or restored) afterwards. The surviving row per region is the most
-- recently updated one, matching the runtime lookup order
-- (ORDER BY updated_at DESC, id DESC).
--
-- Steps:
--   1. Back up the database file (e.g. `cp wompikit.db wompikit.db.bak`).
--   2. Run the read-only pre-check below and review the duplicates it lists.
--   3. Run the migration section.
--   4. Start the API; the log line about the missing unique index must be gone.
--   5. Once satisfied, drop the backup table by hand.

-- ---------------------------------------------------------------------------
-- STEP 2 — read-only pre-check. Expected result: no rows.
-- ---------------------------------------------------------------------------
SELECT
  tenant_id,
  region,
  COUNT(*) AS duplicate_rows,
  GROUP_CONCAT(id) AS credential_ids
FROM wompi_credentials
GROUP BY tenant_id, region
HAVING COUNT(*) > 1;

-- ---------------------------------------------------------------------------
-- STEP 3 — migration (transactional).
-- ---------------------------------------------------------------------------
PRAGMA foreign_keys = OFF; -- must be outside the transaction; no FK points at wompi_credentials

BEGIN;

-- Preserve the original table, including duplicate rows.
ALTER TABLE wompi_credentials RENAME TO wompi_credentials_dup_backup_20261012;

-- The renamed table keeps any index it had; the new table gets its own below.
DROP INDEX IF EXISTS wompi_credentials_tenant_region_unique;

CREATE TABLE wompi_credentials (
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

-- Keep the most recently updated row per (tenant_id, region); the rest stay in
-- the backup table.
INSERT INTO wompi_credentials (
  id, tenant_id, region, app_id, api_key, secret_key, environment,
  is_active, created_at, updated_at
)
SELECT
  b.id, b.tenant_id, b.region, b.app_id, b.api_key, b.secret_key, b.environment,
  b.is_active, b.created_at, b.updated_at
FROM wompi_credentials_dup_backup_20261012 AS b
WHERE NOT EXISTS (
  SELECT 1
  FROM wompi_credentials_dup_backup_20261012 AS newer
  WHERE newer.tenant_id = b.tenant_id
    AND newer.region = b.region
    AND (newer.updated_at > b.updated_at
         OR (newer.updated_at = b.updated_at AND newer.id > b.id))
);

-- The constraint the API depends on (same name as in src/db/schema.ts).
CREATE UNIQUE INDEX wompi_credentials_tenant_region_unique
  ON wompi_credentials (tenant_id, region);

COMMIT;

PRAGMA foreign_keys = ON;
