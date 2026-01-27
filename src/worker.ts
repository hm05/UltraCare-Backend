import * as Sentry from "@sentry/cloudflare";
import { getSupabase } from "./db";

export interface Env {
  APP_ENV: "stage" | "production";
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SENTRY_DSN: string;
}

async function handleRequest(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);

  if (url.pathname === "/health") {
    return new Response(JSON.stringify({ status: "ok" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  if (url.pathname === "/patients") {
    const db = getSupabase(env);
    const { data, error } = await db.from("patients").select("*");

    if (error) {
      throw error; // 👈 auto-captured by Sentry
    }

    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response("Not Found", { status: 404 });
}

export default Sentry.withSentry(
  (env: Env) => ({
    dsn: env.SENTRY_DSN,
    tracesSampleRate: 1.0,
  }),
  {
    async fetch(req: Request, env: Env, ctx: ExecutionContext) {
      return handleRequest(req, env);
    },
  }
);
