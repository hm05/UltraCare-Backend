import {
  uploadToB2,
  deleteFromB2,
  generateB2PresignedUrl,
  listB2Objects,
  b2ConfigFromEnv,
} from "../utils/b2Storage";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { users, reportAttachments, caseReports } from "../db/schema";
import { eq } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const uploadReportFileService = async (
  env: Env,
  userId: string,
  file: File,
  reportId: string | null,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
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

    if (process.env.NODE_ENV !== "production" && (env as any)?.ENVIRONMENT !== "production") {
      const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      console.debug("[Upload]", `File ready: ${sanitizedFileName} (${(file.size / 1024 / 1024).toFixed(2)}MB)`);
    }

    const b2Config = b2ConfigFromEnv(env as unknown as Record<string, string>);
    const publicUrl = await uploadToB2(b2Config, objectName, buffer, file.type, env as unknown as Record<string, string>);

    let linked = false;

    if (reportId) {
      try {
        // Fetch caseId from report first to satisfy schema constraint
        const report = await db.query.caseReports.findFirst({
          where: eq(caseReports.id, reportId),
          columns: { caseId: true }
        });

        if (report?.caseId) {
          await db.insert(reportAttachments).values({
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
  } catch (err) {
    captureServiceError(err, "uploadReportFileService");
    return { error: "An unexpected error occurred while uploading file", status: 500 };
  }
};

export const getSignedUrlService = async (
  env: Env,
  userId: string,
  objectName: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { id: true }
    });

    if (!profile) {
      return { error: "Unauthorized", status: 401 };
    }

    if (!objectName) {
      return { error: "Object name is required", status: 400 };
    }

    const b2Config = b2ConfigFromEnv(env as unknown as Record<string, string>);
    const url = await generateB2PresignedUrl(b2Config, objectName, 3600, env as unknown as Record<string, string>);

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
  env: Env,
  userId: string,
  objectName: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { role: true }
    });

    if (!profile || profile.role !== "doctor") {
      return { error: "Forbidden - Doctor only", status: 403 };
    }

    const b2Config = b2ConfigFromEnv(env as unknown as Record<string, string>);
    await deleteFromB2(b2Config, objectName, env as unknown as Record<string, string>);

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
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profile?.organizationId) {
      return { error: "Organization not found", status: 404 };
    }

    const b2Config = b2ConfigFromEnv(env as unknown as Record<string, string>);
    const objects = await listB2Objects(b2Config, env as unknown as Record<string, string>, profile.organizationId);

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

    const config = b2ConfigFromEnv(env as any);
    
    let objectName: string;
    if (fileUrl.includes("backblazeb2.com") || fileUrl.includes("s3.")) {
      // B2 URL: extract objectName from after the bucket name
      const parts = fileUrl.split(`/${config.bucketName}/`);
      objectName = parts[1] ? decodeURIComponent(parts[1]) : "";
    } else {
      // Legacy OCI URL: keep existing /o/ parsing
      const urlParts = fileUrl.split("/o/");
      objectName = urlParts[1] ? decodeURIComponent(urlParts[1]) : "";
    }

    if (!objectName) {
      return { error: "Could not extract object name from URL", status: 400 };
    }

    const signedUrl = await generateB2PresignedUrl(config, objectName, 3600, env as unknown as Record<string, string>);

    return { data: { signedUrl } };
  } catch (err) {
    captureServiceError(err, "getSignedUrlHandlerService");
    return { error: "An unexpected error occurred while generating signed URL", status: 500 };
  }
};