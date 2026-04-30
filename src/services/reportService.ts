import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { 
  users, 
  caseReports, 
  cases as casesSchema, 
  reportAttachments,
  patients, 
  activityLogs 
} from "../db/schema";
import { eq, and, sql } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────

async function verifyReportAccess(
  env: Env,
  userId: string,
  reportId: string,
): Promise<{ authorized: boolean; organizationId?: string; report?: any }> {
  const db = getDrizzle(env);
  const profile = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { organizationId: true }
  });

  if (!profile?.organizationId) return { authorized: false };

  const report = await db.query.caseReports.findFirst({
    where: eq(caseReports.id, reportId),
    with: {
      case: true
    }
  });

  if (!report || report.case?.organizationId !== profile.organizationId) {
    return { authorized: false };
  }

  return {
    authorized: true,
    organizationId: profile.organizationId,
    report: report,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const listReportsService = async (
  env: Env,
  userId: string,
  caseId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profile?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const caseData = await db.query.cases.findFirst({
      where: and(
        eq(casesSchema.id, caseId),
        eq(casesSchema.organizationId, profile.organizationId)
      ),
      columns: { id: true }
    });

    if (!caseData) {
      return { error: "Case not found", status: 404 };
    }

    const reports = await db.query.caseReports.findMany({
      where: eq(caseReports.caseId, caseId),
      orderBy: [sql`${caseReports.createdAt} DESC`]
    });

    const reportsWithCounts = await Promise.all(
      reports.map(async (report: any) => {
        const [{ count }] = await db
          .select({ count: sql<number>`count(*)` })
          .from(reportAttachments)
          .where(eq(reportAttachments.reportId, report.id));

        return {
          id: report.id,
          type: report.type,
          status: report.status,
          clinical_indication: report.clinicalIndication,
          content: report.content,
          impression: report.impression,
          description: report.description,
          report_type: report.reportType,
          created_at: report.createdAt,
          updated_at: report.updatedAt,
          signed_at: report.signedAt,
          signed_by: report.signedBy,
          last_edited_at: report.lastEditedAt,
          imageCount: count || 0
        };
      })
    );

    return { data: { reports: reportsWithCounts } };
  } catch (err) {
    captureServiceError(err, "listReportsService");
    return { error: "An unexpected error occurred while listing reports", status: 500 };
  }
};

export const getReportService = async (
  env: Env,
  userId: string,
  reportId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized, report } = await verifyReportAccess(env, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    const images = await db.query.reportAttachments.findMany({
      where: eq(reportAttachments.reportId, reportId),
      orderBy: [sql`${reportAttachments.displayOrder}`]
    });

    const patientData = await db.query.patients.findFirst({
      where: eq(patients.id, report.case.patientId)
    });

    const mappedReport = {
      ...report,
      case_id: report.caseId,
      clinical_indication: report.clinicalIndication,
      report_type: report.reportType,
      last_edited_by: report.lastEditedBy,
      last_edited_at: report.lastEditedAt,
      signed_at: report.signedAt,
      signed_by: report.signedBy,
      created_at: report.createdAt,
      updated_at: report.updatedAt,
    };

    const mappedImages = images.map((img: any) => ({
      id: img.id,
      image_url: img.imageUrl,
      caption: img.caption,
      display_order: img.displayOrder,
      is_key_image: img.isKeyImage,
      created_at: img.createdAt
    }));

    const mappedPatient = patientData ? {
      ...patientData,
      organization_id: patientData.organizationId,
      date_of_birth: patientData.dateOfBirth,
      age_years: patientData.ageYears,
      age_months: patientData.ageMonths,
      address_line_1: patientData.addressLine1,
      address_line_2: patientData.addressLine2,
      address_line_3: patientData.addressLine3,
      guardian_name: patientData.guardianName,
      alternate_phone: patientData.alternatePhone,
      number_of_boys: (patientData.medicalHistory as any)?.numberOfBoys,
      number_of_girls: (patientData.medicalHistory as any)?.numberOfGirls,
      pregnancy_weeks: (patientData.medicalHistory as any)?.pregnancyWeeks,
      pregnancy_days: (patientData.medicalHistory as any)?.pregnancyDays,
      created_at: patientData.createdAt,
      updated_at: patientData.updatedAt
    } : null;

    return {
      data: {
        report: {
          ...mappedReport,
          images: mappedImages,
          patient: mappedPatient,
        },
      },
    };
  } catch (err) {
    captureServiceError(err, "getReportService");
    return { error: "An unexpected error occurred while fetching report", status: 500 };
  }
};

export const createReportService = async (
  env: Env,
  userId: string,
  caseId: string,
  body: {
    type: string;
    clinicalIndication?: string;
    content?: string;
    impression?: string;
    status: string;
  },
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!profile?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const caseData = await db.query.cases.findFirst({
      where: and(
        eq(casesSchema.id, caseId),
        eq(casesSchema.organizationId, profile.organizationId)
      ),
      columns: { id: true }
    });

    if (!caseData) {
      return { error: "Case not found", status: 404 };
    }

    const [inserted] = await db.insert(caseReports).values({
      caseId: caseId,
      type: body.type,
      clinicalIndication: body.clinicalIndication || null,
      content: body.content || null,
      impression: body.impression || null,
      status: body.status,
      lastEditedBy: userId,
      lastEditedAt: new Date(),
    }).returning();

    await db.insert(activityLogs).values({
      organizationId: profile.organizationId,
      userId: userId,
      action: "created_report",
      entityType: "case",
      entityId: caseId,
      details: { report_id: inserted.id, report_type: inserted.type, status: inserted.status },
    });

    const mapped = {
      ...inserted,
      case_id: inserted.caseId,
      clinical_indication: inserted.clinicalIndication,
      last_edited_by: inserted.lastEditedBy,
      last_edited_at: inserted.lastEditedAt,
      created_at: inserted.createdAt,
      updated_at: inserted.updatedAt
    };

    return { data: { message: "Report created successfully", report: mapped } };
  } catch (err) {
    captureServiceError(err, "createReportService");
    return { error: "An unexpected error occurred while creating report", status: 500 };
  }
};

export const updateReportService = async (
  env: Env,
  userId: string,
  reportId: string,
  body: {
    clinicalIndication?: string;
    content?: string;
    impression?: string;
    description?: string;
  },
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized, report } = await verifyReportAccess(env, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    if (report.status === "signed") {
      return { error: "Cannot edit signed report", status: 403 };
    }

    const updates: any = {
      lastEditedBy: userId,
      lastEditedAt: new Date(),
    };

    if (body.clinicalIndication !== undefined) updates.clinicalIndication = body.clinicalIndication;
    if (body.content !== undefined)            updates.content            = body.content;
    if (body.impression !== undefined)         updates.impression         = body.impression;
    if (body.description !== undefined)        updates.description        = body.description;

    const [updated] = await db
      .update(caseReports)
      .set(updates)
      .where(eq(caseReports.id, reportId))
      .returning();

    const mapped = {
      ...updated,
      case_id: updated.caseId,
      clinical_indication: updated.clinicalIndication,
      last_edited_by: updated.lastEditedBy,
      last_edited_at: updated.lastEditedAt,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt
    };

    return { data: { message: "Report updated successfully", report: mapped } };
  } catch (err) {
    captureServiceError(err, "updateReportService");
    return { error: "An unexpected error occurred while updating report", status: 500 };
  }
};

export const updateReportStatusService = async (
  env: Env,
  userId: string,
  reportId: string,
  status: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized, report } = await verifyReportAccess(env, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    const updates: any = {
      status,
      lastEditedBy: userId,
      lastEditedAt: new Date(),
    };

    if (status === "signed") {
      updates.signedAt = new Date();
      updates.signedBy = userId;
    }

    const [updated] = await db
      .update(caseReports)
      .set(updates)
      .where(eq(caseReports.id, reportId))
      .returning();

    const mapped = {
      ...updated,
      case_id: updated.caseId,
      clinical_indication: updated.clinicalIndication,
      last_edited_by: updated.lastEditedBy,
      last_edited_at: updated.lastEditedAt,
      signed_at: updated.signedAt,
      signed_by: updated.signedBy,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt
    };

    return { data: { message: "Report status updated", report: mapped } };
  } catch (err) {
    captureServiceError(err, "updateReportStatusService");
    return { error: "An unexpected error occurred while updating report status", status: 500 };
  }
};

export const addReportImageService = async (
  env: Env,
  userId: string,
  reportId: string,
  body: { imageUrl: string; caption?: string; isKeyImage: boolean },
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized, report } = await verifyReportAccess(env, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    const [inserted] = await db.insert(reportAttachments).values({
      reportId: reportId,
      attachmentType: 'image', fileUrl: body.imageUrl, caseId: report.caseId,
      caption: body.caption || null,
      isKeyImage: body.isKeyImage,
      createdBy: userId,
    }).returning();

    const mapped = {
      ...inserted,
      report_id: inserted.reportId,
      image_url: inserted.fileUrl,
      is_key_image: inserted.isKeyImage,
      created_by: inserted.createdBy,
      created_at: inserted.createdAt
    };

    return { data: { message: "Image added successfully", image: mapped } };
  } catch (err) {
    captureServiceError(err, "addReportImageService");
    return { error: "An unexpected error occurred while adding image", status: 500 };
  }
};

export const updateReportImageService = async (
  env: Env,
  userId: string,
  reportId: string,
  imageId: string,
  body: { caption?: string; displayOrder?: number; isKeyImage?: boolean },
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized } = await verifyReportAccess(env, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    const updates: any = {};
    if (body.caption !== undefined)      updates.caption      = body.caption;
    if (body.displayOrder !== undefined) updates.displayOrder = body.displayOrder;
    if (body.isKeyImage !== undefined)   updates.isKeyImage   = body.isKeyImage;

    if (Object.keys(updates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const [updated] = await db
      .update(reportAttachments)
      .set(updates)
      .where(and(
        eq(reportAttachments.id, imageId),
        eq(reportAttachments.reportId, reportId)
      ))
      .returning();

    if (!updated) {
      return { error: "Failed to update image", status: 500 };
    }

    const mapped = {
      ...updated,
      report_id: updated.reportId,
      image_url: updated.fileUrl,
      display_order: updated.displayOrder,
      is_key_image: updated.isKeyImage,
      created_by: updated.createdBy,
      created_at: updated.createdAt
    };

    return { data: { message: "Image updated successfully", image: mapped } };
  } catch (err) {
    captureServiceError(err, "updateReportImageService");
    return { error: "An unexpected error occurred while updating image", status: 500 };
  }
};

export const deleteReportImageService = async (
  env: Env,
  userId: string,
  reportId: string,
  imageId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized } = await verifyReportAccess(env, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    await db
      .delete(reportAttachments)
      .where(and(
        eq(reportAttachments.id, imageId),
        eq(reportAttachments.reportId, reportId)
      ));

    return { data: { message: "Image deleted successfully" } };
  } catch (err) {
    captureServiceError(err, "deleteReportImageService");
    return { error: "An unexpected error occurred while deleting image", status: 500 };
  }
};

export const reorderReportImagesService = async (
  env: Env,
  userId: string,
  reportId: string,
  imageIds: string[],
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const { authorized } = await verifyReportAccess(env, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    const updates = imageIds.map((imageId, index) =>
      db
        .update(reportAttachments)
        .set({ displayOrder: index })
        .where(and(
          eq(reportAttachments.id, imageId),
          eq(reportAttachments.reportId, reportId)
        )),
    );

    await Promise.all(updates);

    return { data: { message: "Images reordered successfully" } };
  } catch (err) {
    captureServiceError(err, "reorderReportImagesService");
    return { error: "An unexpected error occurred while reordering images", status: 500 };
  }
};