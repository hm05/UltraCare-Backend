import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import * as Sentry from "@sentry/node"
import app from "./app";
import "dotenv/config"
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0,
  sendDefaultPii: false,
  environment: "dev",

  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["log", "warn", "error"] }),
  ],
  enableLogs: true,
});

Sentry.logger.info('User triggered test log', { action: 'test_log' })

Sentry.metrics.count('button_click', 1);
Sentry.metrics.gauge('page_load_time', 150);
Sentry.metrics.distribution('response_time', 200);

const IP = process.env.IP || "127.0.0.1"
const PORT = Number(process.env.PORT) || 8000

process.on("uncaughtException", (err) => {
  Sentry.captureException(err);
});

process.on("unhandledRejection", (err) => {
  Sentry.captureException(err);
});

// Serve the built React frontend as static files
const FRONTEND_DIST = resolve(import.meta.dirname, "../../UltraCare-Frontend/dist");
const frontendExists = existsSync(FRONTEND_DIST);

if (frontendExists) {
  // Serve static assets (JS, CSS, images, etc.)
  app.use("/*", serveStatic({ root: FRONTEND_DIST }));

  // SPA fallback: for any non-API GET request that didn't match a static file,
  // serve index.html so React Router handles the route
  const indexHtml = readFileSync(resolve(FRONTEND_DIST, "index.html"), "utf-8");
  app.get("*", (c) => {
    return c.html(indexHtml);
  });

  console.log(`📦 Serving frontend from ${FRONTEND_DIST}`);
} else {
  console.log("⚠️  Frontend dist/ not found — run 'npm run build' in UltraCare-Frontend for production mode");
}

const server = serve({
  fetch: (req) =>
    app.fetch(req, {
      SUPABASE_URL: process.env.SUPABASE_URL!,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY!,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      SENTRY_DSN: process.env.SENTRY_DSN!,
      APP_ENV: "dev",
      OCI_TENANCY_ID: process.env.OCI_TENANCY_ID!,
      OCI_USER_ID: process.env.OCI_USER_ID!,
      OCI_FINGERPRINT: process.env.OCI_FINGERPRINT!,
      OCI_REGION: process.env.OCI_REGION!,
      OCI_NAMESPACE: process.env.OCI_NAMESPACE!,
      OCI_BUCKET_NAME: process.env.OCI_BUCKET_NAME!,
    }),
  port: PORT,
});

console.log(`🚀 Server running on http://${IP}:${PORT}`);

