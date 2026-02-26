import * as Sentry from "@sentry/cloudflare";
import app from "./app";
import type { Env } from "./env";

export default Sentry.withSentry(
  (env: Env) => ({
    dsn: env.SENTRY_DSN,
    sendDefaultPii: false,
  }),
  {
    async fetch(request: Request, env: Env, ctx: ExecutionContext) {
      return app.fetch(request, env, ctx);
    },
  },
);