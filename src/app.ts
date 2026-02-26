import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import { cors } from "hono/cors";
import type { AppBindings } from "./types/app";
import apiRoutes from "./routes";

const app = new Hono<AppBindings>();

app.use("*", prettyJSON());
app.use("/api/*", cors({
  origin: [
    "https://dev.ultracare.pages.dev",
    "https://ultracare.pages.dev",
    "http://localhost:5173",
    "http://localhost:3000",
  ],
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization"],
  credentials: true,
}));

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
      message: err.message,
    },
    500,
  );
});

export default app;
