import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import { getOrganizationLogsService } from "../services/logService";

type AppContext = Context<AppBindings>;

export const getOrganizationLogs = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getOrganizationLogsService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getOrganizationLogs");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};