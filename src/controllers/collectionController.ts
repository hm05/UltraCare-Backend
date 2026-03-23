import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { dateRangeQuerySchema, modifiedCollectionExportSchema } from "../schemas/referral";
import {
  getCollectionInformationService,
  exportCollectionPDFService,
  exportCollectionExcelService,
  exportCollectionMarkdownService,
  exportModifiedCollectionService,
} from "../services/collectionService";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  return c.json({ error: "Validation failed", details: error.flatten().fieldErrors }, 400);
}

export const getCollectionInformation = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = dateRangeQuerySchema.safeParse({
      startDate: query.startDate,
      endDate: query.endDate,
    });
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await getCollectionInformationService(
      supabase,
      user.id,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getCollectionInformation handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportCollectionPDF = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportCollectionPDFService(supabase, user.id, query.startDate, query.endDate);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportCollectionPDF handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportCollectionExcel = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportCollectionExcelService(supabase, user.id, query.startDate, query.endDate);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportCollectionExcel handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportCollectionMarkdown = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportCollectionMarkdownService(supabase, user.id, query.startDate, query.endDate);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportCollectionMarkdown handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportModifiedCollection = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = modifiedCollectionExportSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportModifiedCollectionService(supabase, user.id, {
      ...parsed.data,
      targetAmount: (json as any).targetAmount,
    });
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportModifiedCollection handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};