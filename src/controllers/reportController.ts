import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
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

export const listReportsHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const user = c.get("user");

    const result = await listReportsService(getSupabaseAdmin(c.env), user.id, caseId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("listReports handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getReportHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const user = c.get("user");

    const result = await getReportService(getSupabaseAdmin(c.env), user.id, reportId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createReportHandlerNew = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await createReportService(getSupabaseAdmin(c.env), user.id, caseId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, 201);
  } catch (err) {
    console.error("createReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateReportHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateReportSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await updateReportService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updateReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateReportStatusHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateReportStatusSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await updateReportStatusService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data.status);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updateReportStatus handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const addReportImageHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    if (!reportId) return c.json({ error: "reportId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = addImageSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await addReportImageService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, 201);
  } catch (err) {
    console.error("addReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateReportImageHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    const imageId  = c.req.param("imageId");
    if (!reportId || !imageId) return c.json({ error: "reportId and imageId are required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateImageSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await updateReportImageService(getSupabaseAdmin(c.env), user.id, reportId, imageId, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updateReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteReportImageHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    const imageId  = c.req.param("imageId");
    if (!reportId || !imageId) return c.json({ error: "reportId and imageId are required" }, 400);

    const user = c.get("user");

    const result = await deleteReportImageService(getSupabaseAdmin(c.env), user.id, reportId, imageId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("deleteReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const reorderReportImagesHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    if (!reportId) return c.json({ error: "reportId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = reorderImagesSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await reorderReportImagesService(getSupabaseAdmin(c.env), user.id, reportId, parsed.data.imageIds);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("reorderReportImages handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};