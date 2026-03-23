import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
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

function validationErrorResponse(c: AppContext, error: any) {
  return c.json({ error: "Validation failed", details: error.flatten().fieldErrors }, 400);
}

export const createCaseHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createCaseSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await createCaseService(supabase, authedUser.id, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Case created successfully", case: result.data }, 201);
  } catch (err) {
    console.error("createCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const editCaseHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);
 
    const json = await c.req.json().catch(() => ({}));
    const parsed = editCaseSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await editCaseService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Case updated successfully", case: result.data });
  } catch (err) {
    console.error("editCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const deleteCaseHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await deleteCaseService(supabase, authedUser.id, caseId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Case deleted successfully", case: result.data });
  } catch (err) {
    console.error("deleteCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const logVisitHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);
 
    const json = await c.req.json().catch(() => ({}));
    const parsed = logVisitSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await logVisitService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Visit logged successfully", visit: result.data }, 201);
  } catch (err) {
    console.error("logVisit handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const createReportHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);
 
    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await createReportService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Report added successfully", report: result.data }, 201);
  } catch (err) {
    console.error("createReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const doctorDailyCasesHandler = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = dailyCasesQuerySchema.safeParse({ date: query.date });
    if (!parsed.success) return validationErrorResponse(c, parsed.error);
 
    const today = new Date();
    const dateStr = parsed.data.date ?? today.toISOString().slice(0, 10);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await getDailyCasesService(supabase, authedUser.id, dateStr);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ date: dateStr, cases: result.data });
  } catch (err) {
    console.error("doctorDailyCases handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const getCaseDetailHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await getCaseDetailService(supabase, authedUser.id, caseId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json(result.data);
  } catch (err) {
    console.error("getCaseDetail handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const listAllCasesHandler = async (c: AppContext) => {
  try {
    const q     = c.req.query("q")?.trim() || "";
    const page  = Math.max(1, Number(c.req.query("page")  || 1));
    const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") || 10)));
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await listAllCasesService(supabase, authedUser.id, q, page, limit);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json(result.data);
  } catch (err) {
    console.error("listAllCases handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const deleteReportHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await deleteReportService(supabase, authedUser.id, caseId, reportId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Report deleted successfully" });
  } catch (err) {
    console.error("deleteReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const createDocumentHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);
 
    const json = await c.req.json().catch(() => ({}));
    const parsed = createDocumentSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await createDocumentService(supabase, authedUser.id, caseId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Document added successfully", document: result.data }, 201);
  } catch (err) {
    console.error("createDocument handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
 
export const deleteDocumentHandler = async (c: AppContext) => {
  try {
    const caseId     = c.req.param("caseId");
    const documentId = c.req.param("documentId");
    if (!caseId || !documentId) return c.json({ error: "caseId and documentId are required" }, 400);
 
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
 
    const result = await deleteDocumentService(supabase, authedUser.id, caseId, documentId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);
 
    return c.json({ message: "Document deleted successfully" });
  } catch (err) {
    console.error("deleteDocument handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};