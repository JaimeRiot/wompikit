import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Context } from "hono";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "../db/index.js";
import { tenants, users } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { failedAttemptRateLimit, getClientIp } from "../middleware/rate-limit.js";
import { hashPassword, signJwt, verifyPassword } from "../utils/auth.js";

export const authRouter = new Hono();

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILED_ATTEMPTS = 10;
// Second, IP-independent bucket (see below). Higher on purpose: it is the
// backstop for distributed attempts, and a low value would let anyone lock a
// known email out of the API.
const LOGIN_MAX_FAILED_ATTEMPTS_PER_EMAIL = 30;

async function loginEmail(c: Context): Promise<string> {
  try {
    const body = (await c.req.raw.clone().json()) as { email?: unknown };
    if (typeof body?.email === "string") {
      return body.email.toLowerCase().trim();
    }
  } catch {
    // Not a JSON body: fall back to a shared bucket.
  }
  return "";
}

// Brute-force protection: only failed logins count and a successful login
// clears the bucket. Two independent buckets are used:
//   1. IP + email (primary). The IP comes from getClientIp(), which never
//      trusts a client-settable header unless TRUSTED_PROXY_HOPS declares a
//      proxy chain (see middleware/rate-limit.ts), so an attacker cannot mint
//      fresh buckets by varying X-Forwarded-For.
//   2. Email only (backstop). Catches a distributed attack that rotates IPs,
//      where every attempt would otherwise land in a clean per-IP bucket.
// In-memory (single process); see middleware/rate-limit.ts for the
// multi-instance caveat.
const loginRateLimit = failedAttemptRateLimit({
  windowMs: LOGIN_WINDOW_MS,
  max: LOGIN_MAX_FAILED_ATTEMPTS,
  message: "Too many failed login attempts. Please try again later.",
  key: async (c) => `${getClientIp(c)}|${await loginEmail(c)}`,
});

const loginEmailRateLimit = failedAttemptRateLimit({
  windowMs: LOGIN_WINDOW_MS,
  max: LOGIN_MAX_FAILED_ATTEMPTS_PER_EMAIL,
  message: "Too many failed login attempts for this account. Please try again later.",
  key: async (c) => `email|${await loginEmail(c)}`,
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(2),
  organizationName: z.string().min(2),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

authRouter.post("/register", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { email, password, name, organizationName } = parsed.data;

  // Check if user already exists
  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase().trim()))
    .limit(1);

  if (existingUser) {
    return c.json({ success: false, error: "Email is already registered" }, 409);
  }

  const now = new Date().toISOString();
  const tenantId = `org_${nanoid(16)}`;
  const userId = `usr_${nanoid(16)}`;
  const slug = `${organizationName.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${nanoid(6)}`;

  // Create tenant
  await db.insert(tenants).values({
    id: tenantId,
    name: organizationName,
    slug,
    createdAt: now,
    updatedAt: now,
  });

  // Create user
  await db.insert(users).values({
    id: userId,
    tenantId,
    email: email.toLowerCase().trim(),
    name,
    passwordHash: hashPassword(password),
    role: "owner",
    createdAt: now,
  });

  const token = signJwt({
    userId,
    tenantId,
    email: email.toLowerCase().trim(),
    role: "owner",
  });

  return c.json(
    {
      success: true,
      token,
      user: { id: userId, email, name, role: "owner" },
      tenant: { id: tenantId, name: organizationName, slug },
    },
    201
  );
});

authRouter.post("/login", loginRateLimit, loginEmailRateLimit, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { email, password } = parsed.data;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase().trim()))
    .limit(1);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return c.json({ success: false, error: "Invalid email or password" }, 401);
  }

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, user.tenantId)).limit(1);

  const token = signJwt({
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    role: user.role,
  });

  return c.json({
    success: true,
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    tenant: tenant ? { id: tenant.id, name: tenant.name, slug: tenant.slug } : null,
  });
});

authRouter.get("/me", requireAuth, async (c) => {
  const user = c.get("user");
  const tenantId = c.get("tenantId");

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);

  return c.json({
    success: true,
    user,
    tenant,
  });
});
