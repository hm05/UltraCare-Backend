import { createMiddleware } from "hono/factory";

const RATE_LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

const store = new Map<string, { count: number; resetAt: number }>();

export const rateLimitRegister = createMiddleware(async (c, next) => {
  const ip =
    c.req.header("CF-Connecting-IP") ??
    c.req.header("X-Forwarded-For") ??
    "unknown";

  const now = Date.now();
  const record = store.get(ip);

  if (!record || record.resetAt < now) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  if (record.count >= RATE_LIMIT) {
    return c.json(
      { error: "Too many registration attempts. Try later." },
      429
    );
  }

  record.count++;
  return next();
});
