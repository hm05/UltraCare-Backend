import { createMiddleware } from "hono/factory";
import type { AppBindings } from "../types/app";
import { captureServiceError } from "../utils/sentry";

// ─── Configuration ─────────────────────────────────────────────────────────
const REGISTER_LIMIT = 5;
const REGISTER_WINDOW_SEC = 10 * 60; // 10 minutes

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_SEC = 10 * 60; // 10 minutes

// ─── KV-backed rate limiter ────────────────────────────────────────────────
// Uses Cloudflare KV so limits are shared across all Worker instances/isolates.
// Falls back to allow if KV is unavailable (fail-open to avoid locking out users).

function getClientIp(c: any): string {
  return (
    c.req.header("CF-Connecting-IP") ??
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export async function checkKvRateLimit(
  kv: KVNamespace | undefined,
  key: string,
  limit: number,
  windowSec: number,
): Promise<{ allowed: boolean; remaining: number; retryAfterSec?: number }> {
  // Fail-open: if KV binding is missing (e.g. local dev), allow the request
  if (!kv) {
    return { allowed: true, remaining: limit - 1 };
  }

  try {
    const raw = await kv.get(key);
    const now = Math.floor(Date.now() / 1000);

    if (!raw) {
      // First request in this window
      await kv.put(key, JSON.stringify({ count: 1, resetAt: now + windowSec }), {
        expirationTtl: windowSec,
      });
      return { allowed: true, remaining: limit - 1 };
    }

    const record: { count: number; resetAt: number } = JSON.parse(raw);

    if (record.resetAt < now) {
      // Window expired — reset
      await kv.put(key, JSON.stringify({ count: 1, resetAt: now + windowSec }), {
        expirationTtl: windowSec,
      });
      return { allowed: true, remaining: limit - 1 };
    }

    if (record.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: record.resetAt - now,
      };
    }

    record.count++;
    await kv.put(key, JSON.stringify(record), {
      expirationTtl: record.resetAt - now,
    });
    return { allowed: true, remaining: limit - record.count };
  } catch (err) {
    // KV error — fail-open with a warning log
    captureServiceError(err, "checkKvRateLimit", { step: "kvRead" });
    console.error("[RateLimit] KV error, failing open:", err);
    return { allowed: true, remaining: limit };
  }
}

export const rateLimitRegister = createMiddleware<AppBindings>(async (c, next) => {
  const ip = getClientIp(c);
  const key = `rl:register:${ip}`;
  const kv = (c.env as any)?.RATE_LIMIT_KV as KVNamespace | undefined;

  const result = await checkKvRateLimit(kv, key, REGISTER_LIMIT, REGISTER_WINDOW_SEC);

  if (!result.allowed) {
    c.header("Retry-After", String(result.retryAfterSec));
    c.header("X-RateLimit-Limit", String(REGISTER_LIMIT));
    c.header("X-RateLimit-Remaining", "0");
    return c.json({ error: "Too many registration attempts. Please try again later." }, 429);
  }

  c.header("X-RateLimit-Limit", String(REGISTER_LIMIT));
  c.header("X-RateLimit-Remaining", String(result.remaining));
  return next();
});

export const rateLimitLogin = createMiddleware<AppBindings>(async (c, next) => {
  const ip = getClientIp(c);
  const key = `rl:login:${ip}`;
  const kv = (c.env as any)?.RATE_LIMIT_KV as KVNamespace | undefined;

  const result = await checkKvRateLimit(kv, key, LOGIN_LIMIT, LOGIN_WINDOW_SEC);

  if (!result.allowed) {
    c.header("Retry-After", String(result.retryAfterSec));
    c.header("X-RateLimit-Limit", String(LOGIN_LIMIT));
    c.header("X-RateLimit-Remaining", "0");
    return c.json({ error: "Too many login attempts. Please try again later." }, 429);
  }

  c.header("X-RateLimit-Limit", String(LOGIN_LIMIT));
  c.header("X-RateLimit-Remaining", String(result.remaining));
  return next();
});
