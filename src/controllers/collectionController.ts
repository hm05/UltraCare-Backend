import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import { dateRangeQuerySchema, modifiedCollectionExportSchema } from "../schemas/referral";
import {
  getCollectionInformationService,
  exportCollectionPDFService,
  exportCollectionExcelService,
  exportCollectionMarkdownService,
  exportModifiedCollectionService,
} from "../services/collectionService";

type AppContext = Context<AppBindings>;

export const getCollectionInformation = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = dateRangeQuerySchema.safeParse({
      startDate: query.startDate,
      endDate: query.endDate,
    });
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await getCollectionInformationService(
      supabase,
      user.id,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    if (result.error) return errorResponse(c, result.error, String(result.error), (result.status as any) ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getCollectionInformation");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportCollectionPDF = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportCollectionPDFService(supabase, user.id, query.startDate, query.endDate);
    if (result.error) return errorResponse(c, result.error, String(result.error), (result.status as any) ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportCollectionPDF");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportCollectionExcel = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportCollectionExcelService(supabase, user.id, query.startDate, query.endDate);
    if (result.error) return errorResponse(c, result.error, String(result.error), (result.status as any) ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportCollectionExcel");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportCollectionMarkdown = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportCollectionMarkdownService(supabase, user.id, query.startDate, query.endDate);
    if (result.error) return errorResponse(c, result.error, String(result.error), (result.status as any) ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportCollectionMarkdown");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportModifiedCollection = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = modifiedCollectionExportSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const result = await exportModifiedCollectionService(supabase, user.id, {
      ...parsed.data,
      targetAmount: (json as any).targetAmount,
    });
    if (result.error) return errorResponse(c, result.error, String(result.error), (result.status as any) ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportModifiedCollection");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};