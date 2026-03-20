import * as Sentry from "@sentry/cloudflare";
import app from "./app";
import type { Env } from "./env";

export default Sentry.withSentry(
  (env: Env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.ENVIRONMENT ?? "production",
    release: env.SENTRY_RELEASE ?? undefined,

    // HIPAA: Never send personally identifiable information (PII) to Sentry.
    // Patient names, emails, phone numbers must never appear in error reports.
    sendDefaultPii: false,

    // Sample 100% of errors, but only 10% of performance traces in production
    // to control costs while keeping full error visibility.
    tracesSampleRate: env.ENVIRONMENT === "production" ? 0.1 : 1.0,
    sampleRate: 1.0,

    // Scrub sensitive fields from request data before sending to Sentry.
    // This is a HIPAA compliance requirement.
    beforeSend(event) {
      // Strip any request bodies (may contain patient data)
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;

        // Scrub Authorization header
        if (event.request.headers) {
          delete (event.request.headers as any)["Authorization"];
          delete (event.request.headers as any)["authorization"];
          delete (event.request.headers as any)["Cookie"];
        }
      }

      // Strip user details — we only want the user ID for issue triage,
      // never names or emails.
      if (event.user) {
        event.user = { id: event.user.id };
      }

      return event;
    },

    // Ignore noisy non-actionable errors
    ignoreErrors: [
      "Network request failed",
      "Failed to fetch",
      "Load failed",
      /^401$/,
      /^429$/,
    ],
  }),
  {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      return app.fetch(request, env, ctx);
    },
  },
);
