import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json"
import type { Env } from "./env";

import { getSupabase } from "./db";

const app = new Hono<{ Bindings: Env }>();

app.use("*", prettyJSON())
app.get("/", (c) => {
  return c.json({ message: "Welcome to UltraCare" })
})

app.get("/health", (c) => {
  return c.json({ status : "ok" })
})

app.get("/debug-sentry", () => {
  throw new Error("Debug Sentry error");
});

app.onError((err, c) => {
  console.error(err);

  return c.json(
    {
      error: "Internal Server Error",
      message:
        c.env?.APP_ENV === "dev"
          ? err.message
          : undefined,
    },
    500
  );
});

// login (username + password only)
app.post("/login", async (c) => {
  try {
    const { email, password } = await c.req.json();

    if (!email || !password) {
      return c.json({ error: "Missing credentials" }, 400);
    }

    const supabase = getSupabase(c.env);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return c.json({ error: error.message }, 401);
    }

    return c.json({ user: data.user, session: data.session });
  } catch {
    return c.json({ error: "Internal Server Error" }, 500);
  }
});

export default app;
