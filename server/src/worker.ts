import app from "./app";

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

// Convert Express app to handle Cloudflare Workers requests
function toWeb(req: any): Request {
  const url = new URL(req.url);
  return new Request(url, {
    method: req.method,
    headers: req.headers,
    body: req.body,
  });
}

async function handleRequest(request: Request, env: Env): Promise<Response> {
  // Set environment variables
  process.env.SUPABASE_URL = env.SUPABASE_URL;
  process.env.SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;

  // Parse the URL
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // Route handling
  if (path === "/health" && method === "GET") {
    return new Response(JSON.stringify({ status: "OK" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  if (path === "/patients" && method === "GET") {
    try {
      const { getSupabase } = await import("./db");
      const db = getSupabase(env);

      const { data, error } = await db
        .from("patients")
        .select("*");

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify(data), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error:", err);
      return new Response(JSON.stringify({ error: "Internal Server Error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 404 for unknown routes
  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: any) {
    return handleRequest(request, env);
  },
};