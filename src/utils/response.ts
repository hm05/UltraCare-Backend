import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export const STATUS_CODES = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
} as const;

type StatusCode = typeof STATUS_CODES[keyof typeof STATUS_CODES] | number;

interface SuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

interface ErrorResponse {
  success: false;
  message: string;
  error: string;
}

type ApiResponse<T = unknown> = SuccessResponse<T> | ErrorResponse;

export const sendResponse = <T>(
  c: Context,
  response: ApiResponse<T>,
  statusCode: StatusCode = STATUS_CODES.OK,
) => {
  return c.json(response, statusCode as ContentfulStatusCode);
};

export const successResponse = <T>(
  c: Context,
  data: T,
  message = "Success",
  statusCode: StatusCode = STATUS_CODES.OK,
) => {
  return sendResponse(c, { success: true, message, data }, statusCode);
};

export const errorResponse = (
  c: Context,
  error: unknown,
  message = "An error occurred",
  statusCode: StatusCode = STATUS_CODES.INTERNAL_SERVER_ERROR,
) => {
  return sendResponse(
    c,
    {
      success: false,
      message,
      error: error instanceof Error ? error.message : String(error),
    },
    statusCode,
  );
};

export function validationError(c: Context, error: any) {
  return sendResponse(
    c,
    {
      success: false,
      message: "Validation failed",
      error: JSON.stringify(error.flatten().fieldErrors),
    },
    STATUS_CODES.BAD_REQUEST,
  );
}
