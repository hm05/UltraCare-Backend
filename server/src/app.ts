import express, { Request, Response, NextFunction } from "express";
import * as Sentry from "@sentry/node";

const app = express();

// Middleware
app.use(express.json());

// Routes
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "OK" });
});

app.use(async (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Error:", err);

  Sentry.captureException(err);
  await Sentry.flush(2000); // wait up to 2s to send event

  res.status(500).json({ error: "Internal Server Error" });
});

export default app;
