import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import type { AppBindings } from "./types/app";
import apiRoutes from "./routes";

const app = new Hono<AppBindings>();

app.use("*", prettyJSON());

/** 
 * Health-check endpoint
 */
app.get("/api/health", (c) => {
  return c.json({ message: "Welcome to UltraCare", status: "ok" });
});

/**
 * Debug sentry endpoint
 */
app.get("/api/debug-sentry", () => {
  throw new Error("Debug Sentry error");
});

/**
 * All API routes
 */
app.route("/", apiRoutes);

/**
 * Error handler
 */
app.onError((err, c) => {
  console.error(err);

  return c.json(
    {
      error: "Internal Server Error",
      message: c.env?.APP_ENV === "dev" ? err.message : undefined,
    },
    500,
  );
});

export default app;
