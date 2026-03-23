import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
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

export const exportReportHtmlHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const user = c.get("user");

    const result = await exportReportHtmlService(getSupabaseAdmin(c.env), user.id, user.email ?? "", caseId, reportId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.html, {
      status: 200,
      headers: {
        "Content-Type":        "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportReportHtml handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportReportMarkdownHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const user = c.get("user");

    const result = await exportReportMarkdownService(getSupabaseAdmin(c.env), user.id, user.email ?? "", caseId, reportId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.md, {
      status: 200,
      headers: {
        "Content-Type":        "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportReportMarkdown handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const emailReportHandler = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const json    = await c.req.json().catch(() => ({}));
    const toEmail = json.email;
    if (!toEmail || typeof toEmail !== "string") return c.json({ error: "Destination email is required" }, 400);

    const user = c.get("user");

    try {
      const result = await emailReportService(getSupabaseAdmin(c.env), c.env, user.id, user.email ?? "", caseId, reportId, toEmail);
      if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

      return c.json(result.data);
    } catch (err: any) {
      console.error("Failed to send email:", err);
      return c.json({ error: "Failed to send email", details: err.message }, 500);
    }
  } catch (err) {
    console.error("emailReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const printPatientReport = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const user = c.get("user");

    const result = await printPatientReportService(getSupabaseAdmin(c.env), user.id, user.email ?? "", caseId, reportId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (err) {
    console.error("printPatientReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateReportImage = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const json     = await c.req.json().catch(() => ({}));
    const imageUrl = json.imageUrl;
    if (!imageUrl || typeof imageUrl !== "string") return c.json({ error: "imageUrl is required" }, 400);

    const user = c.get("user");

    const result = await updateReportImageService(getSupabaseAdmin(c.env), user.id, caseId, reportId, imageUrl);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updateReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateReportDescription = async (c: AppContext) => {
  try {
    const caseId   = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const json        = await c.req.json().catch(() => ({}));
    const description = json.description;
    if (!description || typeof description !== "string") return c.json({ error: "description is required" }, 400);

    const user = c.get("user");

    const result = await updateReportDescriptionService(getSupabaseAdmin(c.env), user.id, caseId, reportId, description);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updateReportDescription handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportFormFHandler = async (c: AppContext) => {
  console.log("Form F handler called with caseId:", c.req.param("caseId"));

  try {
    const caseId = c.req.param("caseId");
    if (!caseId) {
      console.log("Form F error: caseId is required");
      return c.json({ error: "caseId is required" }, 400);
    }

    console.log("Form F: Processing case", caseId);

    const user = c.get("user");
    console.log("Form F: User ID", user?.id);

    const result = await exportFormFService(getSupabaseAdmin(c.env), user.id, caseId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (err) {
    console.error("exportFormFHandler error:", err);
    return c.json({
      error:   "Internal Server Error",
      details: err instanceof Error ? err.message : String(err),
    }, 500);
  }
};