import type { Context } from "hono";
import type { AppBindings } from "../types/app";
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
  getDailyRevisitsService,
  getCaseDetailService,
  getPatientDetailService,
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

    const authedUser = c.get("user");

    const result = await createCaseService(c.env, authedUser.id, parsed.data);
    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Case created successfully", STATUS_CODES.CREATED);
  } catch (error) {
    captureServiceError(error, "caseController.createCase");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to create case", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const editCase = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "MISSING_CASE_ID", "Case ID required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = editCaseSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const authedUser = c.get("user");
    const result = await editCaseService(c.env, authedUser.id, caseId, parsed.data);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Case updated successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.editCase");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to update case", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteCase = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "MISSING_CASE_ID", "Case ID required", STATUS_CODES.BAD_REQUEST);

    const authedUser = c.get("user");
    const result = await deleteCaseService(c.env, authedUser.id, caseId);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, null, "Case soft-deleted successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.deleteCase");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to delete case", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const logVisit = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "MISSING_CASE_ID", "Case ID required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = logVisitSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const authedUser = c.get("user");
    const result = await logVisitService(c.env, authedUser.id, caseId, parsed.data);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Visit logged successfully", STATUS_CODES.CREATED);
  } catch (error) {
    captureServiceError(error, "caseController.logVisit");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to log visit", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "MISSING_CASE_ID", "Case ID required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const authedUser = c.get("user");
    const result = await createReportService(c.env, authedUser.id, caseId, parsed.data);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Report added successfully", STATUS_CODES.CREATED);
  } catch (error) {
    captureServiceError(error, "caseController.createReport");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to add report", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return errorResponse(c, "MISSING_PARAMS", "Case ID and Report ID required", STATUS_CODES.BAD_REQUEST);
    }

    const authedUser = c.get("user");
    const result = await deleteReportService(c.env, authedUser.id, caseId, reportId);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, null, "Report deleted successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.deleteReport");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to delete report", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createDocument = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "MISSING_CASE_ID", "Case ID required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createDocumentSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const authedUser = c.get("user");
    const result = await createDocumentService(c.env, authedUser.id, caseId, parsed.data);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Document added successfully", STATUS_CODES.CREATED);
  } catch (error) {
    captureServiceError(error, "caseController.createDocument");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to add document", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteDocument = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const documentId = c.req.param("documentId");

    if (!caseId || !documentId) {
      return errorResponse(c, "MISSING_PARAMS", "Case ID and Document ID required", STATUS_CODES.BAD_REQUEST);
    }

    const authedUser = c.get("user");
    const result = await deleteDocumentService(c.env, authedUser.id, caseId, documentId);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, null, "Document deleted successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.deleteDocument");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to delete document", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getDailyCases = async (c: AppContext) => {
  try {
    const dateQuery = c.req.query("date") ?? new Date().toISOString().split("T")[0];
    const parsed = dailyCasesQuerySchema.safeParse({ date: dateQuery });
    if (!parsed.success) return validationError(c, parsed.error);

    const authedUser = c.get("user");
    const result = await getDailyCasesService(c.env, authedUser.id, parsed.data.date ?? dateQuery);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Daily cases fetched successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.getDailyCases");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to fetch daily cases", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getDailyRevisits = async (c: AppContext) => {
  try {
    const dateQuery = c.req.query("date") ?? new Date().toISOString().split("T")[0];
    const parsed = dailyCasesQuerySchema.safeParse({ date: dateQuery });
    if (!parsed.success) return validationError(c, parsed.error);

    const authedUser = c.get("user");
    const result = await getDailyRevisitsService(c.env, authedUser.id, parsed.data.date ?? dateQuery);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Daily revisits fetched successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.getDailyRevisits");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to fetch daily revisits", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getCaseDetail = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return errorResponse(c, "MISSING_CASE_ID", "Case ID required", STATUS_CODES.BAD_REQUEST);

    const authedUser = c.get("user");
    const result = await getCaseDetailService(c.env, authedUser.id, caseId);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Case details fetched successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.getCaseDetail");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to fetch case details", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getPatientDetail = async (c: AppContext) => {
  try {
    const patientId = c.req.param("patientId");
    if (!patientId) return errorResponse(c, "MISSING_PATIENT_ID", "Patient ID required", STATUS_CODES.BAD_REQUEST);

    const authedUser = c.get("user");
    const result = await getPatientDetailService(c.env, authedUser.id, patientId);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Patient details fetched successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.getPatientDetail");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to fetch patient details", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const listAllCases = async (c: AppContext) => {
  try {
    const q = c.req.query("q") ?? "";
    const page = parseInt(c.req.query("page") ?? "1", 10);
    const limit = parseInt(c.req.query("limit") ?? "10", 10);
    const patientId = c.req.query("patientId") ?? undefined;

    const authedUser = c.get("user");
    const result = await listAllCasesService(c.env, authedUser.id, q, page, limit, patientId);

    if (result.error) {
      return errorResponse(
        c,
        result.error,
        String(result.error),
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Cases retrieved successfully", STATUS_CODES.OK);
  } catch (error) {
    captureServiceError(error, "caseController.listAllCases");
    return errorResponse(c, "INTERNAL_ERROR", "Failed to list cases", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};