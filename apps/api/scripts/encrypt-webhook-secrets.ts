/**
 * One-off data migration: encrypt plaintext `webhooks_config.secret` values.
 *
 * Rows created before webhook secrets were encrypted at rest hold the secret
 * in clear text. This script rewrites them with the same AES-256-GCM helper
 * used for the Wompi credentials (`enc:v1:` format), so
 * `decryptSecret()` keeps reading both old and new rows.
 *
 * It is NOT run automatically: review the dry-run output first.
 *
 * Usage (from apps/api, with the target database and key):
 *   DATABASE_PATH=./wompikit.db WOMPIKIT_ENCRYPTION_KEY=<64 hex chars> \
 *     pnpm tsx scripts/encrypt-webhook-secrets.ts            # dry run
 *   DATABASE_PATH=./wompikit.db WOMPIKIT_ENCRYPTION_KEY=<64 hex chars> \
 *     pnpm tsx scripts/encrypt-webhook-secrets.ts --apply    # writes
 *
 * Idempotent: rows already stored as `enc:v1:` are skipped, so it is safe to
 * re-run after a partial execution.
 */
import { eq } from "drizzle-orm";
import { db } from "../src/db/index.js";
import { webhooksConfig } from "../src/db/schema.js";
import { encryptSecret, getEncryptionKey, isEncryptedValue } from "../src/utils/encryption.js";

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");

  // Fail fast (and before touching any row) when the key is missing/invalid.
  getEncryptionKey();

  const rows = await db
    .select({ id: webhooksConfig.id, secret: webhooksConfig.secret })
    .from(webhooksConfig);

  const pending = rows.filter((row) => !isEncryptedValue(row.secret));

  console.log(
    `[migrate-webhook-secrets] ${rows.length} row(s) scanned, ${pending.length} plaintext row(s) to encrypt.`
  );

  if (pending.length === 0) {
    console.log("[migrate-webhook-secrets] Nothing to do.");
    return;
  }

  if (!apply) {
    for (const row of pending) {
      console.log(`[migrate-webhook-secrets] would encrypt webhook ${row.id}`);
    }
    console.log(
      "[migrate-webhook-secrets] Dry run only. Re-run with --apply to write the changes."
    );
    return;
  }

  for (const row of pending) {
    await db
      .update(webhooksConfig)
      .set({ secret: encryptSecret(row.secret) })
      .where(eq(webhooksConfig.id, row.id));
    console.log(`[migrate-webhook-secrets] encrypted webhook ${row.id}`);
  }

  console.log(`[migrate-webhook-secrets] Done: ${pending.length} row(s) encrypted.`);
}

main().catch((err: unknown) => {
  console.error("[migrate-webhook-secrets] Failed:", err);
  process.exitCode = 1;
});
