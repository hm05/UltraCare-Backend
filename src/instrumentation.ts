import * as Sentry from "@sentry/node";

Sentry.init({
  // Error Logging
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV || "development",
  tracesSampleRate: 1.0,
  sendDefaultPii: false,

  // All Logs
  integrations: [
    // send console.log, console.warn, and console.error calls as logs to Sentry
    Sentry.consoleLoggingIntegration({ levels: ["log", "warn", "error"] }),
  ],
  // Enable logs to be sent to Sentry
  enableLogs: true,
  
});

Sentry.logger.info('User triggered test log', { action: 'test_log' })

// Metrics logging
Sentry.metrics.count('button_click', 1);
Sentry.metrics.gauge('page_load_time', 150);
Sentry.metrics.distribution('response_time', 200);

console.log("Sentry initialized");
