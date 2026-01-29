import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json"
import type { Env } from "./env";

import { getSupabase } from "./db";
import { authMiddleware } from "./middleware/auth";
import { rateLimitRegister } from "./middleware/rateLimit"
import { getSupabaseAdmin } from "./db"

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

app.post("/login", rateLimitRegister, async (c) => {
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

app.post("/register", rateLimitRegister, async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    console.log("Register body:", body);
    const { email, password, firstName, lastName, phone } = body ?? {};

    if (!email || !password || !firstName || !lastName) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    if (password.length < 8) {
      return c.json({ error: "Password must be at least 8 characters" }, 400);
    }

    const supabase = getSupabase(c.env);
    console.log("Calling supabase.auth.signUp");

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });
    console.log("signUp result:", { data, error });

    if (error || !data.user) {
      console.error("Auth signup error:", error);
      return c.json({ error: error?.message ?? "Signup failed" }, 400);
    }
    const adminSupabase = getSupabaseAdmin(c.env);
    const { error: profileError } = await adminSupabase
      .from("profiles")
      .insert({
        id: data.user.id,
        first_name: firstName,
        last_name: lastName,
        phone,
      });

    if (profileError) {
      console.error("Profile insert error:", profileError);
      return c.json(
        { error: profileError.message ?? "Profile setup failed" }, 
        500
      );
    }
    // after signUp succeeds
    // const adminSupabase = getSupabaseAdmin(c.env);
    // const { error: profileError } = await adminSupabase
    //   .from("profiles")
    //   .insert({
    //     id: data.user.id,
    //     first_name: firstName,
    //     last_name: lastName,
    //     phone,
    //   });

    return c.json(
      { message: "Registration successful", user: data.user }, 
      201
    );
  } catch (err){
    console.error("Register handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
});

app.get("/me", authMiddleware, async (c) => {
  const user = c.get("user");

  return c.json({
    id: user.id,
    email: user.email,
  });
});

app.get("/profile", authMiddleware, async (c) => {
  const { id } = c.get("user");
  const supabase = getSupabase(c.env);

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    return c.json({ error: "Profile not found" }, 404);
  }

  return c.json(data);
});

export default app;
