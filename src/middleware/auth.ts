import { createMiddleware } from "hono/factory";
import * as Sentry from "@sentry/cloudflare";
import { verifyAccessToken } from "../utils/crypto";
import type { AppBindings } from "../types/app";

export const authMiddleware = createMiddleware<AppBindings>(async (c, next) => {
  const authHeader = c.req.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const token = authHeader.replace("Bearer ", "");
  const payload = await verifyAccessToken(token, c.env.JWT_SECRET);

  if (!payload) {
    return c.json({ error: "Invalid or expired token" }, 401);
  }

  c.set("user", {
    id: payload.sub,
    role: payload.role,
    organizationId: payload.orgId,
  });

  Sentry.setUser({ id: payload.sub });

  await next();

  Sentry.setUser(null);
});