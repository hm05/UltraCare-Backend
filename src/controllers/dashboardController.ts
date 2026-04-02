import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import { successResponse, errorResponse, STATUS_CODES } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import {
  getDoctorDashboardService,
  getStaffDashboardService,
} from "../services/dashboardService";

type AppContext = Context<AppBindings>;

export const getDoctorDashboard = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getDoctorDashboardService(getSupabase(c.env), user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getDoctorDashboard");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getStaffDashboard = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getStaffDashboardService(getSupabase(c.env), user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getStaffDashboard");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};