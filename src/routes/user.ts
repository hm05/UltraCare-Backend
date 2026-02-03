import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { getSupabase } from "../db";

const userRoutes = new Hono<AppBindings>();

userRoutes.get("/me", authMiddleware, async (c) => {
  const user = c.get("user");

  return c.json({
    id: user.id,
    email: user.email,
  });
});

userRoutes.get("/profile", authMiddleware, async (c) => {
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

export default userRoutes;

