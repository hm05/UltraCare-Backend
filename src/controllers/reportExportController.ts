import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import {
  exportReportHtmlService,
  exportReportMarkdownService,
  emailReportService,
  printPatientReportService,
  updateReportImageService,
  updateReportDescriptionService,
  exportFormFService,
} from "../services/reportExportService";

type AppContext = Context<AppBindings>;

export const exportReportHtml = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await exportReportHtmlService(getSupabaseAdmin(c.env), user.id, user.email ?? "", caseId, reportId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportReportHtml");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportReportMarkdown = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await exportReportMarkdownService(getSupabaseAdmin(c.env), user.id, user.email ?? "", caseId, reportId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportReportMarkdown");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const emailReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const toEmail = json.email;
    if (!toEmail || typeof toEmail !== "string") return errorResponse(c, "Destination email is required", "Destination email is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    try {
      const result = await emailReportService(getSupabaseAdmin(c.env), c.env, user.id, user.email ?? "", caseId, reportId, toEmail);
      if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

      return successResponse(c, result.data, "Success", STATUS_CODES.OK);
    } catch (err: any) {
      captureServiceError(err, "emailReport");
      return errorResponse(c, err.message, "Failed to send email", STATUS_CODES.INTERNAL_SERVER_ERROR);
    }
  } catch (err) {
    captureServiceError(err, "emailReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const printPatientReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await printPatientReportService(getSupabaseAdmin(c.env), user.id, user.email ?? "", caseId, reportId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (err) {
    captureServiceError(err, "printPatientReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateReportImage = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const imageUrl = json.imageUrl;
    if (!imageUrl || typeof imageUrl !== "string") return errorResponse(c, "imageUrl is required", "imageUrl is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await updateReportImageService(getSupabaseAdmin(c.env), user.id, caseId, reportId, imageUrl);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateReportImage");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateReportDescription = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return errorResponse(c, "caseId and reportId are required", "caseId and reportId are required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    const description = json.description;
    if (!description || typeof description !== "string") return errorResponse(c, "description is required", "description is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await updateReportDescriptionService(getSupabaseAdmin(c.env), user.id, caseId, reportId, description);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateReportDescription");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportFormF = async (c: AppContext) => {
  if (process.env.NODE_ENV !== "production" && (c.env as any)?.ENVIRONMENT !== "production") {
    console.debug("[Form F Handler]", "Export requested");
  }

  try {
    const caseId = c.req.param("caseId");
    if (!caseId) {
      if (process.env.NODE_ENV !== "production" && (c.env as any)?.ENVIRONMENT !== "production") {
        console.debug("[Form F Handler]", "Missing caseId parameter");
      }
      return errorResponse(c, "caseId is required", "caseId is required", STATUS_CODES.BAD_REQUEST);
    }

    if (process.env.NODE_ENV !== "production" && (c.env as any)?.ENVIRONMENT !== "production") {
      console.debug("[Form F Handler]", "Processing export request");
    }

    const user = c.get("user");

    const result = await exportFormFService(getSupabaseAdmin(c.env), user.id, caseId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (err) {
    captureServiceError(err, "exportFormF");
    return errorResponse(c, err instanceof Error ? err.message : String(err), "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};