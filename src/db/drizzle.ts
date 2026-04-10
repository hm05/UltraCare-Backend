import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import * as schema from "./schema";
import type { Env } from "../env";
import { captureServiceError } from "../utils/sentry";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 100;

export type DrizzleDatabase = PostgresJsDatabase<typeof schema>;

class DatabaseConnectionError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
    public readonly retryable: boolean = false
  ) {
    super(message);
    this.name = "DatabaseConnectionError";
    Error.captureStackTrace(this, DatabaseConnectionError);
  }
}

class DatabaseUrlError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "DatabaseUrlError";
    Error.captureStackTrace(this, DatabaseUrlError);
  }
}

class JwtDecodeError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "JwtDecodeError";
    Error.captureStackTrace(this, JwtDecodeError);
  }
}

class RlsTransactionError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
    public readonly retryable: boolean = true
  ) {
    super(message);
    this.name = "RlsTransactionError";
    Error.captureStackTrace(this, RlsTransactionError);
  }
}

function resolveConnectionUrl(env?: Env): string {
  const url = env?.DATABASE_URL ?? process.env.DATABASE_URL;

  if (!url) {
    const error = new DatabaseUrlError(
      "DATABASE_URL is not configured. Set it in wrangler.toml [vars] or .dev.vars. " +
      "Troubleshooting: Check Cloudflare dashboard > Workers & Pages > env variables."
    );
    captureServiceError(error, "resolveConnectionUrl", { step: "checkUrl" });
    throw error;
  }

  if (url.includes("dummy") || url.includes("placeholder")) {
    const error = new DatabaseUrlError(
      "DATABASE_URL contains a placeholder value (contains 'dummy' or 'placeholder'). " +
      "Replace it with a real Supabase connection string (Transaction Pooler, port 6543). " +
      "Troubleshooting: Generate credentials in Supabase Dashboard > Settings > Database."
    );
    captureServiceError(error, "resolveConnectionUrl", { step: "checkPlaceholder" });
    throw error;
  }

  if (!url.startsWith("postgres") && !url.startsWith("postgresql")) {
    const error = new DatabaseUrlError(
      `DATABASE_URL must start with 'postgres://' or 'postgresql://'. Received: '${url.substring(0, 20)}'. ` +
      "Troubleshooting: Ensure you're using the Transaction Pooler connection string, not the direct connection."
    );
    captureServiceError(error, "resolveConnectionUrl", { step: "checkProtocol" });
    throw error;
  }

  return url;
}

function decodeJwtPayload(jwt: string): string {
  if (!jwt || !jwt.trim()) {
    const error = new JwtDecodeError(
      "JWT token is empty or whitespace. " +
      "Troubleshooting: Ensure Authorization header is provided and contains a valid Bearer token."
    );
    captureServiceError(error, "decodeJwtPayload", { step: "checkEmpty" });
    throw error;
  }

  const parts = jwt.split(".");
  if (parts.length !== 3) {
    const error = new JwtDecodeError(
      `Invalid JWT format — expected three dot-separated segments, got ${parts.length}. ` +
      "Troubleshooting: Verify the JWT is a valid Supabase access token (not an API key or refresh token)."
    );
    captureServiceError(error, "decodeJwtPayload", { step: "checkSegments" });
    throw error;
  }

  const base64 = parts[1]
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);

  let payload: string;
  try {
    payload = atob(padded);
  } catch (err) {
    const error = new JwtDecodeError(
      "Failed to decode JWT payload from Base64. " +
      "Troubleshooting: Verify the JWT is not corrupted and was issued by Supabase."
    );
    captureServiceError(error, "decodeJwtPayload", { step: "base64Decode", issue: "invalidBase64" });
    throw error;
  }

  try {
    JSON.parse(payload);
  } catch {
    const error = new JwtDecodeError(
      "JWT payload is not valid JSON after Base64 decode. " +
      "Troubleshooting: This may indicate a tampered or malformed token."
    );
    captureServiceError(error, "decodeJwtPayload", { step: "jsonParse", issue: "invalidPayloadJson" });
    throw error;
  }

  return payload;
}

type PostgresErrorCode = {
  code: string;
  message: string;
};

function handlePostgresError(
  err: unknown,
  context: string
): { retryable: boolean; message: string } {
  const pgErr = err as PostgresErrorCode;
  
  if (pgErr.code) {
    switch (pgErr.code) {
      case "53300":
        return {
          retryable: true,
          message: `Connection pool exhausted (${pgErr.code}). ` +
            "Troubleshooting: Check Supabase pooler connections, reduce concurrent queries, or use connection pooling.",
        };
      case "08006":
        return {
          retryable: true,
          message: `Connection failure (${pgErr.code}). Database may be unreachable. ` +
            "Troubleshooting: Verify Supabase project is active and not paused.",
        };
      case "28000":
        return {
          retryable: false,
          message: `Authentication failed (${pgErr.code}). Invalid credentials. ` +
            "Troubleshooting: Verify SUPABASE_SERVICE_ROLE_KEY is correct in wrangler secrets.",
        };
      case "42804":
        return {
          retryable: false,
          message: `Protocol error (${pgErr.code}). Client/server protocol mismatch. ` +
            "Troubleshooting: Update postgres.js version.",
        };
      case "57P03":
        return {
          retryable: true,
          message: `Database unavailable (${pgErr.code}). Database is starting up or in recovery. ` +
            "Troubleshooting: Wait for Supabase to complete startup.",
        };
      default:
        return {
          retryable: pgErr.code.startsWith("53"),
          message: `Postgres error ${pgErr.code}: ${pgErr.message}`,
        };
    }
  }

  const message = err instanceof Error ? err.message : "Unknown database error";
  return { retryable: message.includes("pool") || message.includes("timeout"), message };
}

async function executeWithRetry<T>(
  operation: () => Promise<T>,
  context: string,
  maxRetries: number = MAX_RETRIES
): Promise<T> {
  let lastError: unknown;
  let lastRetryable = false;
  let attempt = 0;

  while (attempt < maxRetries) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const { retryable, message } = handlePostgresError(err, context);
      lastRetryable = retryable;

      if (!retryable || attempt >= maxRetries - 1) {
        const error = new DatabaseConnectionError(
          `${message} (attempt ${attempt + 1}/${maxRetries}). ` +
            "Troubleshooting: Check Sentry for full error details.",
          err,
          false
        );
        captureServiceError(error, context, { step: "maxRetriesReached" });
        throw error;
      }

      const delay = RETRY_DELAY_MS * Math.pow(2, attempt);
      console.warn(`[RETRY] ${context}: ${message}, retrying in ${delay}ms...`);
      
      await new Promise((resolve) => setTimeout(resolve, delay));
      attempt++;
    }
  }

  throw lastError;
}

function createPostgresClient(url: string, service: string): ReturnType<typeof postgres> {
  const client = postgres(url, {
    prepare: false,
    max: 1,
    connect_timeout: 10,
    idle_timeout: 20,
  });

  const originalEnd = client.end.bind(client);
  client.end = async () => {
    try {
      await originalEnd();
    } catch (err) {
      const { message } = handlePostgresError(err, `${service}.end`);
      console.warn(`[CLEANUP] ${service}: ${message}`);
    }
  };

  return client;
}

export function isDrizzleEnabled(env?: Env): boolean {
  const url = env?.DATABASE_URL ?? process.env.DATABASE_URL;
  return !!(url && !url.includes("dummy") && url.startsWith("postgres"));
}

export function getAdminDrizzle(env?: Env): DrizzleDatabase {
  let url: string;
  try {
    url = resolveConnectionUrl(env);
  } catch (err) {
    const error = new DatabaseUrlError(
      "DATABASE_URL validation failed",
      err
    );
    captureServiceError(error, "getAdminDrizzle", { step: "validateUrl" });
    throw error;
  }

  try {
    const client = createPostgresClient(url, "getAdminDrizzle");
    return drizzle(client, { schema });
  } catch (err) {
    const { message, retryable } = handlePostgresError(err, "getAdminDrizzle");
    const error = new DatabaseConnectionError(message, err, retryable);
    captureServiceError(error, "getAdminDrizzle", { step: "createClient" });
    throw error;
  }
}

export function getUserDrizzle(env: Env, jwt: string) {
  if (!jwt || !jwt.trim()) {
    const error = new JwtDecodeError(
      "getUserDrizzle: JWT token is required for RLS-scoped queries. " +
      "Troubleshooting: Ensure Authorization middleware validates the token before calling this function."
    );
    captureServiceError(error, "getUserDrizzle", { step: "validatejwt" });
    throw error;
  }

  let claimsJson: string;
  try {
    claimsJson = decodeJwtPayload(jwt);
  } catch (err) {
    if (err instanceof JwtDecodeError) throw err;
    const error = new JwtDecodeError("Failed to decode JWT token", err);
    captureServiceError(error, "getUserDrizzle", { step: "decodejwt" });
    throw error;
  }

  let url: string;
  try {
    url = resolveConnectionUrl(env);
  } catch (err) {
    const error = new DatabaseUrlError(
      "DATABASE_URL validation failed",
      err
    );
    captureServiceError(error, "getUserDrizzle", { step: "validateUrl" });
    throw error;
  }

  let client: ReturnType<typeof postgres>;
  let db: DrizzleDatabase;

  try {
    client = createPostgresClient(url, "getUserDrizzle");
    db = drizzle(client, { schema });
  } catch (err) {
    const { message, retryable } = handlePostgresError(err, "getUserDrizzle");
    const error = new DatabaseConnectionError(message, err, retryable);
    captureServiceError(error, "getUserDrizzle", { step: "createClient" });
    throw error;
  }

  async function withRLS<T>(
    callback: (tx: DrizzleDatabase) => Promise<T>
  ): Promise<T> {
    const transactionStart = Date.now();
    
    try {
      return await db.transaction(async (tx) => {
        try {
          await tx.execute(sql`SET LOCAL role = 'authenticated'`);
        } catch (err) {
          const { message, retryable } = handlePostgresError(err, "setRole");
          const error = new RlsTransactionError(
            `Failed to set RLS role: ${message}. ` +
              "Troubleshooting: Verify database role 'authenticated' exists.",
            err,
            retryable
          );
          captureServiceError(error, "withRLS", { step: "setRole" });
          throw error;
        }

        try {
          await tx.execute(sql`SET LOCAL request.jwt.claims = ${claimsJson}`);
        } catch (err) {
          const { message, retryable } = handlePostgresError(err, "setJwtClaims");
          const error = new RlsTransactionError(
            `Failed to set JWT claims: ${message}. ` +
              "Troubleshooting: Check JWT payload format.",
            err,
            retryable
          );
          captureServiceError(error, "withRLS", { step: "setJwtClaims" });
          throw error;
        }

        return callback(tx as unknown as DrizzleDatabase);
      });
    } catch (err: unknown) {
      const duration = Date.now() - transactionStart;
      
      if (err instanceof RlsTransactionError || err instanceof DatabaseConnectionError) {
        throw err;
      }

      const { message, retryable } = handlePostgresError(err, "withRLS");
      const error = new RlsTransactionError(
        `Transaction failed after ${duration}ms: ${message}. ` +
          "Troubleshooting: Check if Supabase project is paused or rate-limited.",
        err,
        retryable
      );
      captureServiceError(error, "withRLS", { step: "transaction", duration: String(duration) });
      throw error;
    }
  }

  return { db, withRLS };
}

export function getDrizzle(env?: Env): DrizzleDatabase {
  return getAdminDrizzle(env);
}

export {
  DatabaseConnectionError,
  DatabaseUrlError,
  JwtDecodeError,
  RlsTransactionError,
};