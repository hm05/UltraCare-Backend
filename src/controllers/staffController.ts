import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { successResponse, errorResponse, STATUS_CODES } from "../utils/response";
import {
  createStaffService,
  updateStaffService,
  deleteStaffService,
  getStaffListService,
  getStaffDetailService,
  markStaffAbsentService
} from "../services/staffService";
import { captureServiceError } from "../utils/sentry";

type AppContext = Context<AppBindings>;

export const createStaff = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();
    const result = await createStaffService(c.env, user.id, body);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.BAD_REQUEST);
    return successResponse(c, result.data, "Staff created successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "createStaff");
    return errorResponse(c, "INTERNAL_ERROR", "Invalid request data", STATUS_CODES.BAD_REQUEST);
  }
};

export const updateStaff = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const staffId = c.req.param("id")!;
    const body = await c.req.json();
    const result = await updateStaffService(c.env, user.id, staffId, body);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.BAD_REQUEST);
    return successResponse(c, result.data, "Staff updated successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateStaff");
    return errorResponse(c, "INTERNAL_ERROR", "Invalid request data", STATUS_CODES.BAD_REQUEST);
  }
};

export const deleteStaff = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const staffId = c.req.param("id")!;
    const result = await deleteStaffService(c.env, user.id, staffId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.BAD_REQUEST);
    return successResponse(c, result.data, "Staff deleted successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteStaff");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to delete staff", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getStaffList = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const monthStr = c.req.query("month");
    const yearStr = c.req.query("year");

    const month = monthStr ? parseInt(monthStr, 10) : undefined;
    const year = yearStr ? parseInt(yearStr, 10) : undefined;

    const result = await getStaffListService(c.env, user.id, month, year);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.BAD_REQUEST);
    return successResponse(c, result.data, "Staff list fetched successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getStaffList");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to fetch staff", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getStaffDetail = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const staffId = c.req.param("id")!;
    const result = await getStaffDetailService(c.env, user.id, staffId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.NOT_FOUND);
    return successResponse(c, result.data, "Staff detail fetched successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getStaffDetail");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to fetch staff details", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const markStaffAbsent = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const staffId = c.req.param("id")!;
    const { date } = await c.req.json();
    if (!date) return errorResponse(c, "MISSING_DATE", "Date is required", STATUS_CODES.BAD_REQUEST);

    const result = await markStaffAbsentService(c.env, user.id, staffId, date);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.BAD_REQUEST);
    return successResponse(c, result.data, "Staff marked absent successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "markStaffAbsent");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to mark absent", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};
