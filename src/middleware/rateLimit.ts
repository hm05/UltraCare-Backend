import { createMiddleware } from "hono/factory";

// Simple in-memory rate limiters.
// NOTE: For Cloudflare Workers, this memory is per-isolate and
// should be complemented with a KV/Redis-based solution in production.

const REGISTER_RATE_LIMIT = 5;
const REGISTER_WINDOW_MS = 10 * 60 * 1000;

const LOGIN_RATE_LIMIT = 10;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

type RateRecord = { count: number; resetAt: number };

const registerStore = new Map<string, RateRecord>();
const loginStore = new Map<string, RateRecord>();

function getClientIp(c: any) {
  return (
    c.req.header("CF-Connecting-IP") ??
    c.req.header("X-Forwarded-For") ??
    "unknown"
  );
}

function checkRateLimit(
  store: Map<string, RateRecord>,
  ip: string,
  limit: number,
  windowMs: number,
) {
  const now = Date.now();
  const record = store.get(ip);

  if (!record || record.resetAt < now) {
    store.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }

  if (record.count >= limit) {
    return { allowed: false, remaining: 0, retryAfterMs: record.resetAt - now };
  }

  record.count++;
  return { allowed: true, remaining: limit - record.count };
}

export const rateLimitRegister = createMiddleware(async (c, next) => {
  const ip = getClientIp(c);
  const result = checkRateLimit(
    registerStore,
    ip,
    REGISTER_RATE_LIMIT,
    REGISTER_WINDOW_MS,
  );

  if (!result.allowed) {
    return c.json(
      { error: "Too many registration attempts. Try later." },
      429,
    );
  }

  return next();
});

export const rateLimitLogin = createMiddleware(async (c, next) => {
  const ip = getClientIp(c);
  const result = checkRateLimit(
    loginStore,
    ip,
    LOGIN_RATE_LIMIT,
    LOGIN_WINDOW_MS,
  );

  if (!result.allowed) {
    return c.json(
      { error: "Too many login attempts. Please try again later." },
      429,
    );
  }

  return next();
});
