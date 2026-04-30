import { createMiddleware } from "hono/factory";
import type { AppBindings } from "../types/app";

export const doctorOnly = createMiddleware<AppBindings>(async (c, next) => {
  const user = c.get("user");

  if (!user?.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  if (user.role !== "doctor" && user.role !== "admin") {
    return c.json({ error: "Forbidden" }, 403);
  }

  await next();
});

export const staffOnly = createMiddleware<AppBindings>(async (c, next) => {
  const user = c.get("user");

  if (!user?.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  if (user.role !== "staff") {
    return c.json({ error: "Forbidden" }, 403);
  }

  await next();
});