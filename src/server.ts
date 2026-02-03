import { serve } from "@hono/node-server";
import * as Sentry from "@sentry/node"
import app from "./app";
import "dotenv/config"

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

const server = serve({
  fetch: (req) =>
    app.fetch(req, {
      SUPABASE_URL: process.env.SUPABASE_URL!,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY!,
      SENTRY_DSN: process.env.SENTRY_DSN!,
      APP_ENV: "dev",
    }),
  port: PORT,
});

console.log(`🚀 Local server running on http://${IP}:${PORT}`);
