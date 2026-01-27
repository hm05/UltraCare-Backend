import express, { Request, Response, NextFunction } from "express";
import * as Sentry from "@sentry/cloudflare";
import { getSupabase } from "./db";

const app = express();

// Middleware
app.use(express.json());

// Routes
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "OK" });
});

app.get("/patients", async (_req, res) => {
  const db = getSupabase(process.env as any);

  const { data, error } = await db
    .from("patients")
    .select("*");

  if (error) throw error;

  res.json(data);
});

app.use(async (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Error:", err);

  Sentry.captureException(err);
  await Sentry.flush(2000); // wait up to 2s to send event

  res.status(500).json({ error: "Internal Server Error" });
});

export default app;
