import * as Sentry from "@sentry/cloudflare";

/**
 * Shared helper: captures an exception in Sentry with a required `service` tag
 * and any optional extra tags (e.g. `step`, `issue`).
 *
 * Usage:
 *   captureServiceError(err, "myFunctionName");
 *   captureServiceError(err, "myFunctionName", { step: "profileInsert" });
 */
export function captureServiceError(
  err: unknown,
  service: string,
  extras?: Record<string, string>,
): void {
  console.error(`[Error in ${service}]:`, err);
  Sentry.captureException(err, {
    tags: { service, ...extras },
  });
}
