import { captureServiceError } from "../utils/sentry";

export type FeatureFlag = "drizzle" | "drizzle_parallel";

export interface FeatureFlags {
  drizzle: boolean;
  drizzle_parallel: boolean;
  drizzle_log_performance: boolean;
  drizzle_circuit_breaker: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  drizzle: false,
  drizzle_parallel: false,
  drizzle_log_performance: false,
  drizzle_circuit_breaker: false,
};

let cachedFlags: FeatureFlags | null = null;

export function getFeatureFlags(env?: Record<string, string>): FeatureFlags {
  if (cachedFlags) return cachedFlags;

  const envFlags = env as Record<string, string> | undefined;
  
  cachedFlags = {
    drizzle: envFlags?.DRIZZLE_ENABLED === "true",
    drizzle_parallel: envFlags?.DRIZZLE_PARALLEL === "true",
    drizzle_log_performance: envFlags?.DRIZZLE_LOG_PERFORMANCE === "true",
    drizzle_circuit_breaker: envFlags?.DRIZZLE_CIRCUIT_BREAKER === "true",
  };

  return cachedFlags;
}

export function isDrizzleEnabled(env?: Record<string, string>): boolean {
  return getFeatureFlags(env).drizzle;
}

export function isParallelModeEnabled(env?: Record<string, string>): boolean {
  return getFeatureFlags(env).drizzle_parallel;
}

export function shouldLogPerformance(env?: Record<string, string>): boolean {
  return getFeatureFlags(env).drizzle_log_performance;
}

export function resetFeatureFlags(): void {
  cachedFlags = null;
}

export interface QueryResult<T> {
  data?: T;
  error?: string;
  source: "supabase" | "drizzle";
  durationms: number;
}

export interface ParallelResult<T> {
  supabase: QueryResult<T>;
  drizzle?: QueryResult<T>;
  diff?: {
    dataMatches: boolean;
    timingDiffMs: number;
    error?: string;
  };
}

const CONCURRENCY_THRESHOLD_MS = 100;

export async function runParallel<T>(
  supabaseQuery: () => Promise<T>,
  drizzleQuery: () => Promise<T>,
  env?: Record<string, string>
): Promise<ParallelResult<T>> {
  const startTime = Date.now();
  const shouldLog = shouldLogPerformance(env);

  let supabaseResult: QueryResult<T>;
  let drizzleResult: QueryResult<T> | undefined;
  let supabaseCompleted = false;
  let drizzleCompleted = false;
  let supabaseDuration = 0;
  let drizzleDuration = 0;

  const supabasePromise = supabaseQuery()
    .then((data) => {
      supabaseCompleted = true;
      supabaseDuration = Date.now() - startTime;
      return { data, source: "supabase" as const, durationms: supabaseDuration };
    })
    .catch((err) => {
      supabaseCompleted = true;
      supabaseDuration = Date.now() - startTime;
      const errorMsg = err instanceof Error ? err.message : "Unknown error";
      captureServiceError(err, "parallelQuery", { step: "supabase" });
      return { error: errorMsg, source: "supabase" as const, durationms: supabaseDuration };
    });

  const drizzlePromise = drizzleQuery()
    .then((data) => {
      drizzleCompleted = true;
      drizzleDuration = Date.now() - startTime;
      return { data, source: "drizzle" as const, durationms: drizzleDuration };
    })
    .catch((err) => {
      drizzleCompleted = true;
      drizzleDuration = Date.now() - startTime;
      const errorMsg = err instanceof Error ? err.message : "Unknown error";
      captureServiceError(err, "parallelQuery", { step: "drizzle" });
      return { error: errorMsg, source: "drizzle" as const, durationms: drizzleDuration };
    });

  supabaseResult = await supabasePromise;
  drizzleResult = await drizzlePromise;

  let dataMatches = false;
  let timingDiffMs = 0;
  let diffError: string | undefined;

  if (drizzleResult && supabaseResult.data && drizzleResult.data) {
    try {
      dataMatches = JSON.stringify(supabaseResult.data) === JSON.stringify(drizzleResult.data);
    } catch {
      dataMatches = false;
      diffError = "Failed to compare data";
    }
    timingDiffMs = Math.abs(supabaseResult.durationms - drizzleResult.durationms);
  }

  if (shouldLog) {
    console.log(`[PARALLEL_QUERY] Supabase: ${supabaseResult.durationms}ms, Drizzle: ${drizzleResult?.durationms ?? "N/A"}ms`);
    
    if (!dataMatches && supabaseResult.data && drizzleResult?.data) {
      console.warn(`[PARALLEL_QUERY] DATA MISMATCH:`, diffError);
    }
  }

  return {
    supabase: supabaseResult,
    drizzle: drizzleResult,
    diff: {
      dataMatches,
      timingDiffMs,
      error: diffError,
    },
  };
}

export async function runWithFallback<T>(
  primaryQuery: () => Promise<T>,
  fallbackQuery: () => Promise<T>,
  options?: {
    timeoutMs?: number;
    onSuccess?: () => void;
    onFallback?: (err: Error) => void;
    fallbackOnTimeout?: boolean;
    env?: Record<string, string>;
  }
): Promise<QueryResult<T>> {
  const startTime = Date.now();
  const timeout = options?.timeoutMs ?? 5000;
  const flags = getFeatureFlags(options?.env);
  const circuitBreaker = flags.drizzle_circuit_breaker;

  let primaryResult: QueryResult<T>;
  let fallbackTriggered = false;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Primary query timeout")), timeout);
    });

    primaryResult = await Promise.race([
      primaryQuery().then((data) => ({ data, source: "drizzle" as const, durationms: Date.now() - startTime })),
      timeoutPromise,
    ]);

    if (circuitBreaker) {
      CircuitBreaker.recordSuccess();
    }

    options?.onSuccess?.();
    return primaryResult;
  } catch (primaryErr) {
    if (circuitBreaker && primaryErr instanceof Error && primaryErr.message !== "Primary query timeout") {
      CircuitBreaker.recordFailure();
    }

    const isTimeout = primaryErr instanceof Error && primaryErr.message === "Primary query timeout";
    
    if (flags.drizzle_parallel || isTimeout || fallbackTriggered) {
      if (circuitBreaker && CircuitBreaker.isOpen()) {
        fallbackTriggered = true;
        options?.onFallback?.(primaryErr as Error);
        const fallbackStart = Date.now();
        
        try {
          const fallbackResult = await fallbackQuery();
          return { data: fallbackResult, source: "supabase" as const, durationms: Date.now() - fallbackStart };
        } catch (fallbackErr) {
          const errMsg = fallbackErr instanceof Error ? fallbackErr.message : "Fallback failed";
          captureServiceError(fallbackErr, "fallbackQuery", { step: "fallback" });
          throw new Error(`Both queries failed. Primary: ${primaryErr}, Fallback: ${errMsg}`);
        }
      }
    }

    throw primaryErr;
  }
}

const FAILURE_THRESHOLD = 5;
const RECOVERY_WINDOW_MS = 60000;

interface CircuitState {
  failures: number;
  lastFailureTime: number;
  isOpen: boolean;
}

const circuitState: CircuitState = {
  failures: 0,
  lastFailureTime: 0,
  isOpen: false,
};

export const CircuitBreaker = {
  recordSuccess() {
    circuitState.failures = 0;
    circuitState.isOpen = false;
  },

  recordFailure() {
    circuitState.failures += 1;
    circuitState.lastFailureTime = Date.now();
    
    if (circuitState.failures >= FAILURE_THRESHOLD) {
      circuitState.isOpen = true;
      setTimeout(() => {
        circuitState.failures = 0;
        circuitState.isOpen = false;
      }, RECOVERY_WINDOW_MS);
    }
  },

  isOpen(): boolean {
    if (circuitState.lastFailureTime && Date.now() - circuitState.lastFailureTime > RECOVERY_WINDOW_MS) {
      circuitState.failures = 0;
      circuitState.isOpen = false;
    }
    return circuitState.isOpen;
  },

  getState(): CircuitState {
    return { ...circuitState };
  },

  reset() {
    circuitState.failures = 0;
    circuitState.lastFailureTime = 0;
    circuitState.isOpen = false;
  },
};

export interface PerformanceMetrics {
  endpoint: string;
  supabaseAvgMs: number;
  drizzleAvgMs: number;
  divergenceCount: number;
  totalQueries: number;
  lastUpdated: number;
}

const metrics = new Map<string, PerformanceMetrics>();

export function recordQueryPerformance(
  endpoint: string,
  result: ParallelResult<any>
): void {
  const existing = metrics.get(endpoint) || {
    endpoint,
    supabaseAvgMs: 0,
    drizzleAvgMs: 0,
    divergenceCount: 0,
    totalQueries: 0,
    lastUpdated: 0,
  };

  const supabaseDuration = result.supabase.durationms;
  const drizzleDuration = result.drizzle?.durationms ?? 0;

  existing.supabaseAvgMs = (existing.supabaseAvgMs * existing.totalQueries + supabaseDuration) / (existing.totalQueries + 1);
  existing.drizzleAvgMs = (existing.drizzleAvgMs * existing.totalQueries + drizzleDuration) / (existing.totalQueries + 1);
  
  if (!result.diff?.dataMatches) {
    existing.divergenceCount += 1;
  }
  
  existing.totalQueries += 1;
  existing.lastUpdated = Date.now();

  metrics.set(endpoint, existing);
}

export function getMetrics(endpoint?: string): PerformanceMetrics | Map<string, PerformanceMetrics> {
  if (endpoint) {
    return metrics.get(endpoint) ?? {
      endpoint,
      supabaseAvgMs: 0,
      drizzleAvgMs: 0,
      divergenceCount: 0,
      totalQueries: 0,
      lastUpdated: 0,
    };
  }
  return new Map(metrics);
}

export function clearMetrics(): void {
  metrics.clear();
}