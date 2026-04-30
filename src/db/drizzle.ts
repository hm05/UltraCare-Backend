import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import type { Env } from "../env";
import { captureServiceError } from "../utils/sentry";

export type DrizzleDatabase = ReturnType<typeof drizzle<typeof schema>>;

export function getDrizzle(env?: Env): DrizzleDatabase {
  const url = env?.DATABASE_URL ?? (typeof process !== "undefined" ? process.env?.DATABASE_URL : undefined);
  if (!url || !url.startsWith("postgres")) {
    const err = new Error(
      "DATABASE_URL is missing or invalid. " +
      "Set it with: npx wrangler secret put DATABASE_URL. " +
      "Value: your Neon or Supabase connection pooler string."
    );
    captureServiceError(err, "getDrizzle");
    throw err;
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

// Alias used in some services
export const getDrizzleFromEnv = getDrizzle;
export const getAdminDrizzle = getDrizzle;

// getUserDrizzle: for RLS-scoped queries (currently same as getDrizzle, RLS
// enforced via explicit org filters in every query)
export function getUserDrizzle(env: Env, _jwt: string): { db: DrizzleDatabase } {
  return { db: getDrizzle(env) };
}

// Export DrizzleDatabase convenience type alias
export type { DrizzleDatabase as DrizzleClient };