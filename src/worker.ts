import * as Sentry from "@sentry/cloudflare";
import app from "./app";
import type {Env} from "./env"

export default Sentry.withSentry(
  (env: Env) => {
    const { id: versionId } = env.CF_VERSION_METADATA;
    
    return {
      dsn: env.SENTRY_DSN,
      release: versionId,
      sendDefaultPii: false,
      environment: env.APP_ENV
    };
  },
  {
    async fetch(request: Request, env: Env, ctx: ExecutionContext) {
      Sentry.captureMessage("Something failed", "error");
      console.log("User triggered test log", { action: "test_log" });
      console.warn("Something odd happened");
      console.error("Something failed");

      Sentry.addBreadcrumb({
        category: "custom",
        message: "User triggered test log",
        level: "info",
        data: {
          action: "test_log",
        },
      });

      if (env.APP_ENV === "stage" && env.SUPABASE_URL?.includes("prod")) {
        throw new Error("PROD database detected in STAGE environment");
      }
      return app.fetch(request, env, ctx);
    },
  },
);