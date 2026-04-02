import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import { z } from "zod";
import {
  listReportsService,
  getReportService,
  createReportService,
  updateReportService,
  updateReportStatusService,
  addReportImageService,
  updateReportImageService,
  deleteReportImageService,
  reorderReportImagesService,
} from "../services/reportService";

type AppContext = Context<AppBindings>;

// ─────────────────────────────────────────────────────────────────────────────
// Validation schemas
// ─────────────────────────────────────────────────────────────────────────────

const createReportSchema = z.object({
  type: z.enum(["Sonography", "Obs. Sonography", "X-Ray", "C.T.", "M.R.I.", "other"]),
  clinicalIndication: z.string().optional(),
  content: z.string().optional(),
  impression: z.string().optional(),
  status: z.enum(["draft", "final"]).default("draft"),
});

const updateReportSchema = z.object({
  clinicalIndication: z.string().optional(),
  content: z.string().optional(),
  impression: z.string().optional(),
  description: z.string().optional(),
});

const updateReportStatusSchema = z.object({
  status: z.enum(["draft", "final", "signed"]),
});

const addImageSchema = z.object({
  imageUrl: z.string().url(),
  caption: z.string().optional(),
  isKeyImage: z.boolean().default(false),
});

const updateImageSchema = z.object({
  caption: z.string().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isKeyImage: z.boolean().optional(),
});

const reorderImagesSchema = z.object({
  imageIds: z.array(z.string().uuid()),
});

// ─────────────────────────────────────────────────────────────────────────────
// Handlers
// ─────────────────────────────────────────────────────────────────────────────

export const listReports = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await listReportsService(getSupabaseAdmin(c.env), user.id, caseId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "listReports");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await getReportService(getSupabaseAdmin(c.env), user.id, reportId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);
    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await createReportService(getSupabaseAdmin(c.env), user.id, caseId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Resource created successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "createReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateReportSchema.safeParse(json);
    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await updateReportService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateReportStatus = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateReportStatusSchema.safeParse(json);
    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await updateReportStatusService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data.status);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateReportStatus");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const addReportImage = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    if (!reportId) return errorResponse(c, "reportId is required", "reportId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = addImageSchema.safeParse(json);
    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await addReportImageService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Resource created successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "addReportImage");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateReportImage = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    const imageId = c.req.param("imageId");
    if (!reportId || !imageId) return errorResponse(c, "reportId and imageId are required", "reportId and imageId are required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateImageSchema.safeParse(json);
    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await updateReportImageService(getSupabaseAdmin(c.env), user.id, reportId, imageId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateReportImage");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteReportImage = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    const imageId = c.req.param("imageId");
    if (!reportId || !imageId) return errorResponse(c, "reportId and imageId are required", "reportId and imageId are required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await deleteReportImageService(getSupabaseAdmin(c.env), user.id, reportId, imageId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteReportImage");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const reorderReportImages = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    if (!reportId) return errorResponse(c, "reportId is required", "reportId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = reorderImagesSchema.safeParse(json);
    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await reorderReportImagesService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data.imageIds);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "reorderReportImages");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};