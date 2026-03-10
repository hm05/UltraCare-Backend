import { createMiddleware } from "hono/factory";
import * as Sentry from "@sentry/cloudflare";
import type { AppBindings } from "../types/app";

/**
 * Request ID middleware — assigns a unique ID to every request.
 * This ID is returned in the X-Request-ID response header and set
 * in the Sentry scope, making it easy to correlate frontend errors
 * with backend logs.
 */
export const requestId = createMiddleware<AppBindings>(async (c, next) => {
  const id =
    c.req.header("X-Request-ID") ??
    crypto.randomUUID();

  // Make available to Sentry
  Sentry.setTag("request_id", id);

  c.header("X-Request-ID", id);
  await next();
});

/**
 * HIPAA Audit Log middleware — logs access to sensitive endpoints.
 * 
 * For medical data systems, HIPAA's Security Rule (45 CFR §164.312(b))
 * requires audit controls that record access to electronic PHI (ePHI).
 * 
 * This middleware logs: who accessed what, when, and from where.
 * Logs go to console (captured by Sentry/Cloudflare Logs).
 */
export const auditLog = createMiddleware<AppBindings>(async (c, next) => {
  const start = Date.now();
  const requestId = c.res.headers.get("X-Request-ID") ?? "unknown";

  await next();

  const durationMs = Date.now() - start;
  const user = c.get("user");
  const status = c.res.status;

  // Structured audit log — machine-parseable for compliance reporting
  console.log(JSON.stringify({
    type: "AUDIT",
    timestamp: new Date().toISOString(),
    requestId,
    method: c.req.method,
    path: c.req.path,
    status,
    durationMs,
    userId: user?.id ?? null,
    ip: c.req.header("CF-Connecting-IP") ?? c.req.header("X-Forwarded-For") ?? null,
    country: c.req.header("CF-IPCountry") ?? null,
  }));
});
