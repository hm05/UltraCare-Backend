import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { AppBindings } from "./types/app";
import apiRoutes from "./routes";
import { requestId, auditLog } from "./middleware/audit";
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

// ─── All API Routes ────────────────────────────────────────────────────────
app.route("/api", apiRoutes);

app.onError((err, c) => {
  console.error("[UltraCare Error]", {
    path: c.req.path,
    method: c.req.method,
    error: err.message,
    stack: err.stack,
  });

  return c.json(
    { error: "An unexpected error occurred. Please try again." },
    500,
  );
});

app.onError((err, c) => {
  Sentry.captureException(err);
  return c.json({ error: "Internal Server Error" }, 500);
});

export default app;
