import type { SupabaseClient } from "@supabase/supabase-js";
import {
  uploadToOCI,
  deleteFromOCI,
  generatePresignedUrl,
  listOCIObjects,
  ociConfigFromEnv,
} from "../utils/ociStorage";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { profiles, reportDocuments, caseReports } from "../db/schema";
import { eq } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const uploadReportFileService = async (
  supabase: SupabaseClient,
  env: any,
  userId: string,
  file: File,
  reportId: string | null,
): Promise<ServiceResult<any>> => {
  try {
    const envObj = (supabase as any).env || env;
    if (isDrizzleEnabled(envObj)) {
      const db = getDrizzle(envObj);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { role: true, organizationId: true }
      });

      if (!profile) {
        return { error: "User profile not found", status: 404 };
      }

      if (profile.role !== "doctor" && profile.role !== "staff") {
        return { error: "Forbidden", status: 403 };
      }

      const allowedTypes = [
        "image/jpeg", "image/png", "image/jpg",
        "application/dicom", "application/octet-stream", "application/pdf",
      ];

      const isValidType =
        allowedTypes.includes(file.type) ||
        file.name.toLowerCase().endsWith(".dcm") ||
        file.name.toLowerCase().endsWith(".dicom");

      if (!isValidType) {
        return { error: "Invalid file type. Allowed: JPG, PNG, PDF, DICOM (.dcm)", status: 400 };
      }

      const maxSize = 100 * 1024 * 1024;
      if (file.size > maxSize) {
        return {
          error: `File too large. Max size is 100MB. Your file: ${(file.size / 1024 / 1024).toFixed(2)}MB`,
          status: 400,
        };
      }

      const timestamp = Date.now();
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const objectName = `${profile.organizationId}/${timestamp}-${sanitizedName}`;

      const arrayBuffer = await file.arrayBuffer();
      const buffer = new Uint8Array(arrayBuffer);

      if (process.env.NODE_ENV !== "production" && (envObj as any)?.ENVIRONMENT !== "production") {
        const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
        console.debug("[Upload]", `File ready: ${sanitizedFileName} (${(file.size / 1024 / 1024).toFixed(2)}MB)`);
      }

      const ociConfig = ociConfigFromEnv(envObj as unknown as Record<string, string>);
      const publicUrl = await uploadToOCI(ociConfig, objectName, buffer, file.type, envObj as unknown as Record<string, string>);

      let linked = false;

      if (reportId) {
        try {
          // Fetch caseId from report first to satisfy schema constraint
          const report = await db.query.caseReports.findFirst({
            where: eq(caseReports.id, reportId),
            columns: { caseId: true }
          });

          if (report?.caseId) {
            await db.insert(reportDocuments).values({
              caseId: report.caseId,
              reportId: reportId,
              fileUrl: publicUrl,
              fileName: file.name,
              fileSize: file.size,
              contentType: file.type,
            });
            linked = true;
          }
          await db
            .update(caseReports)
            .set({ imageUrl: publicUrl })
            .where(eq(caseReports.id, reportId));
        } catch (docError: any) {
          captureServiceError(docError, "uploadReportFileService", { step: "reportDocumentLink" });
        }
      }

      return {
        data: {
          success: true,
          url: publicUrl,
          objectName,
          size: file.size,
          sizeFormatted: `${(file.size / 1024 / 1024).toFixed(2)}MB`,
          linkedToReport: linked,
          reportId: reportId ?? undefined,
          uploadedBy: profile.role,
          uploadedAt: new Date().toISOString(),
        },
      };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile) {
      return { error: "User profile not found", status: 404 };
    }

    if (profile.role !== "doctor" && profile.role !== "staff") {
      return { error: "Forbidden", status: 403 };
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/jpg",
      "application/dicom",
      "application/octet-stream",
      "application/pdf",
    ];

    const isValidType =
      allowedTypes.includes(file.type) ||
      file.name.toLowerCase().endsWith(".dcm") ||
      file.name.toLowerCase().endsWith(".dicom");

    if (!isValidType) {
      return { error: "Invalid file type. Allowed: JPG, PNG, PDF, DICOM (.dcm)", status: 400 };
    }

    const maxSize = 100 * 1024 * 1024;
    if (file.size > maxSize) {
      return {
        error: `File too large. Max size is 100MB. Your file: ${(file.size / 1024 / 1024).toFixed(2)}MB`,
        status: 400,
      };
    }

    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const objectName = `${profile.organization_id}/${timestamp}-${sanitizedName}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);

    if (process.env.NODE_ENV !== "production" && (env as any)?.ENVIRONMENT !== "production") {
      const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      console.debug("[Upload]", `File ready: ${sanitizedFileName} (${(file.size / 1024 / 1024).toFixed(2)}MB)`);
    }

    const ociConfig = ociConfigFromEnv(env as unknown as Record<string, string>);
    const publicUrl = await uploadToOCI(ociConfig, objectName, buffer, file.type, env as unknown as Record<string, string>);

    let linked = false;

    if (reportId) {
      const { error: docError } = await supabase
        .from("report_documents")
        .insert({
          report_id: reportId,
          file_url: publicUrl,
          file_name: file.name,
          file_size: file.size,
          content_type: file.type,
        });

      if (!docError) {
        linked = true;
        await supabase
          .from("case_reports")
          .update({ image_url: publicUrl })
          .eq("id", reportId);
      } else {
        captureServiceError(docError, "uploadReportFileService", { step: "reportDocumentLink" });
      }
    }

    return {
      data: {
        success: true,
        url: publicUrl,
        objectName,
        size: file.size,
        sizeFormatted: `${(file.size / 1024 / 1024).toFixed(2)}MB`,
        linkedToReport: linked,
        reportId: reportId ?? undefined,
        uploadedBy: profile.role,
        uploadedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    captureServiceError(err, "uploadReportFileService");
    return { error: "An unexpected error occurred while uploading file", status: 500 };
  }
};

export const getSignedUrlService = async (
  supabase: SupabaseClient,
  env: any,
  userId: string,
  objectName: string,
): Promise<ServiceResult<any>> => {
  try {
    const envObj = (supabase as any).env || env;
    if (isDrizzleEnabled(envObj)) {
      const db = getDrizzle(envObj);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { id: true }
      });

      if (!profile) {
        return { error: "Unauthorized", status: 401 };
      }

      if (!objectName) {
        return { error: "Object name is required", status: 400 };
      }

      const ociConfig = ociConfigFromEnv(envObj as unknown as Record<string, string>);
      const url = await generatePresignedUrl(ociConfig, objectName, 3600, envObj as unknown as Record<string, string>);

      return {
        data: {
          url,
          expiresIn: 3600,
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .single();

    if (!profile) {
      return { error: "Unauthorized", status: 401 };
    }

    if (!objectName) {
      return { error: "Object name is required", status: 400 };
    }

    const ociConfig = ociConfigFromEnv(env as unknown as Record<string, string>);
    const url = await generatePresignedUrl(ociConfig, objectName, 3600, env as unknown as Record<string, string>);

    return {
      data: {
        url,
        expiresIn: 3600,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
    };
  } catch (err) {
    captureServiceError(err, "getSignedUrlService");
    return { error: "An unexpected error occurred while generating signed URL", status: 500 };
  }
};

export const deleteReportFileService = async (
  supabase: SupabaseClient,
  env: any,
  userId: string,
  objectName: string,
): Promise<ServiceResult<any>> => {
  try {
    const envObj = (supabase as any).env || env;
    if (isDrizzleEnabled(envObj)) {
      const db = getDrizzle(envObj);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { role: true }
      });

      if (!profile || profile.role !== "doctor") {
        return { error: "Forbidden - Doctor only", status: 403 };
      }

      const ociConfig = ociConfigFromEnv(envObj as unknown as Record<string, string>);
      await deleteFromOCI(ociConfig, objectName, envObj as unknown as Record<string, string>);

      return {
        data: {
          success: true,
          message: "File deleted successfully",
          deletedAt: new Date().toISOString(),
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();

    if (!profile || profile.role !== "doctor") {
      return { error: "Forbidden - Doctor only", status: 403 };
    }

    const ociConfig = ociConfigFromEnv(env as unknown as Record<string, string>);
    await deleteFromOCI(ociConfig, objectName, env as unknown as Record<string, string>);

    return {
      data: {
        success: true,
        message: "File deleted successfully",
        deletedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    captureServiceError(err, "deleteReportFileService");
    return { error: "An unexpected error occurred while deleting file", status: 500 };
  }
};

export const listFilesService = async (
  supabase: SupabaseClient,
  env: any,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const envObj = (supabase as any).env || env;
    if (isDrizzleEnabled(envObj)) {
      const db = getDrizzle(envObj);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profile?.organizationId) {
        return { error: "Organization not found", status: 404 };
      }

      const ociConfig = ociConfigFromEnv(envObj as unknown as Record<string, string>);
      const objects = await listOCIObjects(ociConfig, envObj as unknown as Record<string, string>, profile.organizationId);

      const totalSize = objects.reduce((sum: number, obj: any) => sum + (obj.size || 0), 0);

      return {
        data: {
          files: objects.map((obj: any) => ({
            name: obj.name,
            size: obj.size || 0,
            sizeFormatted: `${((obj.size || 0) / 1024 / 1024).toFixed(2)}MB`,
            createdAt: obj.timeCreated,
            updatedAt: obj.timeModified,
          })),
          totalFiles: objects.length,
          totalSize,
          totalSizeFormatted: `${(totalSize / 1024 / 1024).toFixed(2)}MB`,
          organizationId: profile.organizationId,
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 404 };
    }

    const ociConfig = ociConfigFromEnv(env as unknown as Record<string, string>);
    const objects = await listOCIObjects(ociConfig, env as unknown as Record<string, string>, profile.organization_id);

    const totalSize = objects.reduce((sum: number, obj: any) => sum + (obj.size || 0), 0);

    return {
      data: {
        files: objects.map((obj: any) => ({
          name: obj.name,
          size: obj.size || 0,
          sizeFormatted: `${((obj.size || 0) / 1024 / 1024).toFixed(2)}MB`,
          createdAt: obj.timeCreated,
          updatedAt: obj.timeModified,
        })),
        totalFiles: objects.length,
        totalSize,
        totalSizeFormatted: `${(totalSize / 1024 / 1024).toFixed(2)}MB`,
        organizationId: profile.organization_id,
      },
    };
  } catch (err) {
    captureServiceError(err, "listFilesService");
    return { error: "An unexpected error occurred while listing files", status: 500 };
  }
};

export const getSignedUrlHandlerService = async (
  env: any,
  fileUrl: string,
): Promise<ServiceResult<any>> => {
  try {
    if (!fileUrl || !fileUrl.trim()) {
      return { error: "fileUrl is required to generate a signed URL", status: 400 };
    }

    // OCI Object Storage URLs look like: .../n/{namespace}/b/{bucket}/o/{object-path}
    const urlParts = fileUrl.split("/o/");
    if (urlParts.length < 2 || !urlParts[1]) {
      console.error("[uploadService] Could not extract object name from URL:", fileUrl);
      return { error: "Invalid file URL format — expected '.../o/{objectName}' path structure", status: 400 };
    }

    const objectName = decodeURIComponent(urlParts[1]).trim();
    if (!objectName) {
      console.error("[uploadService] Object name is empty after extraction from URL:", fileUrl);
      return { error: "Could not extract object name from URL — ensure the URL includes the full object path after /o/", status: 400 };
    }

    let bucketName: string;
    if (fileUrl.includes("/b/UltraCare-assets/")) {
      bucketName = "UltraCare-assets";
    } else if (fileUrl.includes("/b/UltraCare/")) {
      bucketName = "UltraCare";
    } else {
      console.error("[uploadService] Unknown bucket in URL:", fileUrl);
      return { error: "Unknown bucket in URL", status: 400 };
    }

    const config = ociConfigFromEnv(env as any);
    config.bucketName = bucketName;

    const signedUrl = await generatePresignedUrl(config, objectName, 3600, env as unknown as Record<string, string>);

    return { data: { signedUrl } };
  } catch (err) {
    console.error('[uploadService] getSignedUrlHandlerService error:', err);
    captureServiceError(err, "getSignedUrlHandlerService");
    return { error: "An unexpected error occurred while generating signed URL", status: 500 };
  }
};