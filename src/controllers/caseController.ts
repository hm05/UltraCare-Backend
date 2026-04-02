import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import {
  createCaseSchema,
  editCaseSchema,
  logVisitSchema,
  createReportSchema,
  createDocumentSchema,
  dailyCasesQuerySchema,
} from "../schemas/case";

import {
  createCaseService,
  editCaseService,
  deleteCaseService,
  logVisitService,
  createReportService,
  getDailyCasesService,
  getCaseDetailService,
  listAllCasesService,
  deleteReportService,
  createDocumentService,
  deleteDocumentService,
} from "../services/caseService";

type AppContext = Context<AppBindings>;

export const createCase = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createCaseSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await createCaseService(supabase, authedUser.id, parsed.data);
    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Case created successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "createCase");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const editCase = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = editCaseSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await editCaseService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Case updated successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "editCase");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteCase = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await deleteCaseService(supabase, authedUser.id, caseId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Case deleted successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteCase");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const logVisit = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = logVisitSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await logVisitService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Visit logged successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "logVisit");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await createReportService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Report added successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "createReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const doctorDailyCases = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = dailyCasesQuerySchema.safeParse({ date: query.date });
    if (!parsed.success) return validationError(c, parsed.error);

    const today = new Date();
    const dateStr = parsed.data.date ?? today.toISOString().slice(0, 10);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await getDailyCasesService(supabase, authedUser.id, dateStr);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, { date: dateStr, cases: result.data }, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "doctorDailyCases");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getCaseDetail = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await getCaseDetailService(supabase, authedUser.id, caseId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getCaseDetail");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const listAllCases = async (c: AppContext) => {
  try {
    const q = c.req.query("q")?.trim() || "";
    const page = Math.max(1, Number(c.req.query("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") || 10)));

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await listAllCasesService(supabase, authedUser.id, q, page, limit);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "listAllCases");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await deleteReportService(supabase, authedUser.id, caseId, reportId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, null, "Report deleted successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createDocument = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createDocumentSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await createDocumentService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Document added successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "createDocument");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteDocument = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const documentId = c.req.param("documentId");
    if (!caseId || !documentId) return errorResponse(c, "caseId and documentId are required", "caseId and documentId are required", STATUS_CODES.BAD_REQUEST);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const result = await deleteDocumentService(supabase, authedUser.id, caseId, documentId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, null, "Document deleted successfully", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteDocument");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};