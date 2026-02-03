import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import type { AppBindings } from "./types/app";
import apiRoutes from "./routes";

const app = new Hono<AppBindings>();

app.use("*", prettyJSON());

app.get("/", (c) => {
  return c.json({ message: "Welcome to UltraCare" });
});

app.get("/health", (c) => {
  return c.json({ status: "ok" });
});

app.get("/debug-sentry", () => {
  throw new Error("Debug Sentry error");
});

app.route("/", apiRoutes);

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
