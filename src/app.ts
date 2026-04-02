import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { AppBindings } from "./types/app";
import apiRoutes from "./routes";
import { requestId, auditLog } from "./middleware/audit";
import { configureGeneralBodyLimit } from "./middleware/bodyLimitConfig";
import * as Sentry from "@sentry/cloudflare";

const app = new Hono<AppBindings>();

// ─── Request ID (must be first) ────────────────────────────────────────────
app.use("*", requestId);

// ─── Security Headers ──────────────────────────────────────────────────────
// HIPAA/security best practice: strict transport, no sniffing, no framing.
app.use("*", secureHeaders({
  strictTransportSecurity: "max-age=63072000; includeSubDomains; preload",
  xContentTypeOptions: "nosniff",
  xFrameOptions: "DENY",
  referrerPolicy: "no-referrer",
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
  },
}));

// ─── Audit Logging ─────────────────────────────────────────────────────────
// HIPAA §164.312(b) requires audit controls for ePHI access.
app.use("/api/*", auditLog);

// ─── Pretty JSON ───────────────────────────────────────────────────────────
app.use("*", prettyJSON());

// ─── CORS ──────────────────────────────────────────────────────────────────
app.use("/api/*", cors({
  origin: [
    "https://dev.ultracare.pages.dev",
    "https://ultracare.pages.dev",
    "http://localhost:5173",
    "http://localhost:3000",
  ],
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
  credentials: true,
  maxAge: 86400,
}));

// ─── Request Body Size Limits ──────────────────────────────────────────────
configureGeneralBodyLimit(app);

// ─── All API Routes ────────────────────────────────────────────────────────
app.route("/api", apiRoutes);

// ─── Global Error Handler ──────────────────────────────────────────────────
// INTENTIONAL EXCEPTION to the "use captureServiceError" rule.
// This is the app-level catch-all (app.onError) for uncategorized/unhandled errors.
// There is no service tag to pass, so direct Sentry.captureException is correct here.
// The paired console.error provides local operational context (path/method) for Cloudflare Logs.
// Do NOT refactor this to use captureServiceError — there is no meaningful service name.
app.onError((err, c) => {
  const isProd = c.env?.ENVIRONMENT === "production";

  console.error("[UltraCare Error]", {
    path: c.req.path,
    method: c.req.method,
    error: err.message,
    ...(isProd ? {} : { stack: err.stack }),
  });

  Sentry.captureException(err);

  return c.json(
    { success: false, message: "An unexpected error occurred.", error: "Internal Server Error" },
    500,
  );
});

export default app;
