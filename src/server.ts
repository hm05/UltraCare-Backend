import "dotenv/config";
// import "./instrumentation"
import * as Sentry from "@sentry/cloudflare";
import app from "./app.js";
import { getSupabase } from "./db";

const PORT = parseInt(process.env.PORT || "5000", 10);
const IP = process.env.IP || "127.0.0.1";

// Error handlers - log but don't crash
process.on("uncaughtException", (error) => {
  console.error("uncaughtException:", error);
  Sentry.captureException(error);
});

process.on("unhandledRejection", (reason) => {
  console.error("unhandledRejection:", reason);
  Sentry.captureException(reason);
});

app.listen(PORT, IP, () => {
  console.log(`Server running on http://${IP}:${PORT}`);
});
