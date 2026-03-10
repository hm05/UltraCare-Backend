import { createMiddleware } from "hono/factory";
import * as Sentry from "@sentry/cloudflare";
import { getSupabase } from "../db";
import type { AppBindings } from "../types/app";

export const authMiddleware = createMiddleware<AppBindings>(async (c, next) => {
  const authHeader = c.req.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const token = authHeader.replace("Bearer ", "");
  const supabase = getSupabase(c.env);

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    return c.json({ error: "Invalid or expired token" }, 401);
  }

  const userId = data.user.id;

  c.set("user", {
    id: userId,
    email: data.user.email,
  });

  // Set user ID in Sentry scope for error attribution.
  // HIPAA: We only set the ID — never the email or name.
  Sentry.setUser({ id: userId });

  await next();

  // Clear user from Sentry scope after the request
  Sentry.setUser(null);
});
