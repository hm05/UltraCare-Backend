import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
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
      return c.json({ error: "No file provided" }, 400);
    }

    const file     = fileEntry as File;
    const reportId = formData.get("reportId") as string | null;

    const result = await uploadReportFileService(supabase, c.env, user.id, file, reportId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err: any) {
    console.error("Error uploading file:", err);
    return c.json({ error: "Internal Server Error", details: err.message }, 500);
  }
};

export const getSignedUrl = async (c: AppContext) => {
  try {
    const user       = c.get("user");
    const objectName = c.req.param("filename");

    const result = await getSignedUrlService(getSupabase(c.env), c.env, user.id, objectName);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err: any) {
    console.error("Error getting signed URL:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteReportFile = async (c: AppContext) => {
  try {
    const user       = c.get("user");
    const objectName = c.req.param("filename");

    const result = await deleteReportFileService(getSupabase(c.env), c.env, user.id, objectName);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err: any) {
    console.error("Error deleting file:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const listFiles = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await listFilesService(getSupabase(c.env), c.env, user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err: any) {
    console.error("Error listing files:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getSignedUrlHandler = async (c: AppContext) => {
  try {
    const fileUrl = c.req.query("url");
    if (!fileUrl) return c.json({ error: "File URL is required" }, 400);

    const result = await getSignedUrlHandlerService(c.env, fileUrl);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err: any) {
    console.error("getSignedUrl error:", err);
    return c.json({ error: err.message || "Failed to generate signed URL" }, 500);
  }
};