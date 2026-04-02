import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import {
  uploadReportFileService,
  getSignedUrlService,
  deleteReportFileService,
  listFilesService,
  getSignedUrlHandlerService,
} from "../services/uploadService";

type AppContext = Context<AppBindings>;

export const uploadReportFile = async (c: AppContext) => {
  try {
    const supabase  = getSupabaseAdmin(c.env);
    const user      = c.get("user");
    const formData  = await c.req.formData();
    const fileEntry = formData.get("file");

    if (!fileEntry || typeof fileEntry === "string") {
      return errorResponse(c, "No file provided", "No file provided", STATUS_CODES.BAD_REQUEST);
    }

    const file     = fileEntry as File;
    const reportId = formData.get("reportId") as string | null;

    const result = await uploadReportFileService(supabase, c.env, user.id, file, reportId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err: any) {
    captureServiceError(err, "uploadReportFile");
    return errorResponse(c, err.message, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getSignedUrl = async (c: AppContext) => {
  try {
    const user       = c.get("user");
    const objectName = c.req.param("filename");
    if (!objectName) return errorResponse(c, "filename is required", "filename is required", STATUS_CODES.BAD_REQUEST);

    const result = await getSignedUrlService(getSupabase(c.env), c.env, user.id, objectName);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err: any) {
    captureServiceError(err, "getSignedUrl");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteReportFile = async (c: AppContext) => {
  try {
    const user       = c.get("user");
    const objectName = c.req.param("filename");
    if (!objectName) return errorResponse(c, "filename is required", "filename is required", STATUS_CODES.BAD_REQUEST);

    const result = await deleteReportFileService(getSupabase(c.env), c.env, user.id, objectName);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err: any) {
    captureServiceError(err, "deleteReportFile");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const listFiles = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await listFilesService(getSupabase(c.env), c.env, user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err: any) {
    captureServiceError(err, "listFiles");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getSignedUrlFromUrl = async (c: AppContext) => {
  try {
    const fileUrl = c.req.query("url");
    if (!fileUrl) return errorResponse(c, "File URL is required", "File URL is required", STATUS_CODES.BAD_REQUEST);

    const result = await getSignedUrlHandlerService(c.env, fileUrl);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err: any) {
    captureServiceError(err, "getSignedUrlFromUrl");
    return errorResponse(c, err.message || "Failed to generate signed URL", err.message || "Failed to generate signed URL", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};