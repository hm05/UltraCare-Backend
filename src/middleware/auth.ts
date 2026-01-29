import { createMiddleware } from "hono/factory";
import { getSupabase } from "../db";
import type { Env } from "../env";

export const authMiddleware = createMiddleware<{
  Bindings: Env;
  Variables: {
    user: {
      id: string;
      email?: string;
    };
  };
}>(async (c, next) => {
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

  c.set("user", {
    id: data.user.id,
    email: data.user.email,
  });

  await next();
});
