import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const tenants = sqliteTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull().default("owner"), // 'owner' | 'admin' | 'member'
  createdAt: text("created_at").notNull(),
});

// One credential set per tenant and region: the UNIQUE(tenant_id, region)
// index is what makes the upsert in routes/credentials.ts atomic, and it is
// what keeps credential lookups (.limit(1)) unambiguous. Existing databases
// need migrations/0001_wompi_credentials_unique_tenant_region.sql.
export const wompiCredentials = sqliteTable(
  "wompi_credentials",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    region: text("region").notNull().default("sv"), // 'sv' | 'gt' | 'pa'
    appId: text("app_id").notNull(),
    apiKey: text("api_key").notNull(),
    secretKey: text("secret_key").notNull(),
    environment: text("environment").notNull().default("sandbox"), // 'sandbox' | 'production'
    isActive: integer("is_active").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("wompi_credentials_tenant_region_unique").on(table.tenantId, table.region),
  ]
);

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyPrefix: text("key_prefix").notNull(), // 'wk_live_' | 'wk_test_'
  keyHash: text("key_hash").notNull().unique(),
  scopes: text("scopes").notNull().default("all"),
  lastUsedAt: text("last_used_at"),
  createdAt: text("created_at").notNull(),
});

export const webhooksConfig = sqliteTable("webhooks_config", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  active: integer("active").notNull().default(1),
  eventsSubscribed: text("events_subscribed").notNull().default("*"),
  createdAt: text("created_at").notNull(),
});

export const webhookDeliveries = sqliteTable("webhook_deliveries", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  webhookId: text("webhook_id")
    .notNull()
    .references(() => webhooksConfig.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  payload: text("payload").notNull(),
  statusCode: integer("status_code").notNull(),
  responseBody: text("response_body"),
  durationMs: integer("duration_ms").notNull(),
  success: integer("success").notNull(),
  createdAt: text("created_at").notNull(),
});
