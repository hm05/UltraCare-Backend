import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { 
  profiles, 
  caseReports, 
  cases as casesSchema, 
  reportImages, 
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
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
): Promise<{ authorized: boolean; organizationId?: string; report?: any }> {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profile = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id, role")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { authorized: false };
  }

  const { data: report } = await supabase
    .from("case_reports")
    .select(`
      *,
      case:cases!inner(
        id,
        case_number,
        organization_id,
        patient_id,
        service_type,
        referred_by
      )
    `)
    .eq("id", reportId)
    .single();

  if (!report) {
    return { authorized: false };
  }

  const caseData: any = Array.isArray(report.case) ? report.case[0] : report.case;

  if (caseData.organization_id !== profile.organization_id) {
    return { authorized: false };
  }

  return {
    authorized: true,
    organizationId: profile.organization_id,
    report: { ...report, case: caseData },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const listReportsService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
            .from(reportImages)
            .where(eq(reportImages.reportId, report.id));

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
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: caseData } = await supabase
      .from("cases")
      .select("id, organization_id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!caseData) {
      return { error: "Case not found", status: 404 };
    }

    const { data: reports, error } = await supabase
      .from("case_reports")
      .select(`
        id,
        type,
        status,
        clinical_indication,
        content,
        impression,
        description,
        report_type,
        created_at,
        updated_at,
        signed_at,
        signed_by,
        last_edited_at
      `)
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    if (error) {
      captureServiceError(error, "listReportsService");
      return { error: error.message, status: 500 };
    }

    const reportsWithCounts = await Promise.all(
      (reports || []).map(async (report) => {
        const { count } = await supabase
          .from("report_images")
          .select("id", { count: "exact", head: true })
          .eq("report_id", report.id);

        return { ...report, imageCount: count || 0 };
      }),
    );

    return { data: { reports: reportsWithCounts } };
  } catch (err) {
    captureServiceError(err, "listReportsService");
    return { error: "An unexpected error occurred while listing reports", status: 500 };
  }
};

export const getReportService = async (
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized, report } = await verifyReportAccess(supabase, userId, reportId);

      if (!authorized || !report) {
        return { error: "Report not found", status: 404 };
      }

      const images = await db.query.reportImages.findMany({
        where: eq(reportImages.reportId, reportId),
        orderBy: [sql`${reportImages.displayOrder}`]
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
        number_of_boys: patientData.numberOfBoys,
        number_of_girls: patientData.numberOfGirls,
        pregnancy_weeks: patientData.pregnancyWeeks,
        pregnancy_days: patientData.pregnancyDays,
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
    }

    const { authorized, report } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    const { data: images } = await supabase
      .from("report_images")
      .select("id, image_url, caption, display_order, is_key_image, created_at")
      .eq("report_id", reportId)
      .order("display_order");

    const { data: patient } = await supabase
      .from("patients")
      .select("*")
      .eq("id", report.case.patient_id)
      .single();

    return {
      data: {
        report: {
          ...report,
          images: images || [],
          patient,
        },
      },
    };
  } catch (err) {
    captureServiceError(err, "getReportService");
    return { error: "An unexpected error occurred while fetching report", status: 500 };
  }
};

export const createReportService = async (
  supabase: SupabaseClient,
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: caseData } = await supabase
      .from("cases")
      .select("id, organization_id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!caseData) {
      return { error: "Case not found", status: 404 };
    }

    const { data, error } = await supabase
      .from("case_reports")
      .insert({
        case_id: caseId,
        type: body.type,
        clinical_indication: body.clinicalIndication || null,
        content: body.content || null,
        impression: body.impression || null,
        status: body.status,
        last_edited_by: userId,
        last_edited_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "createReportService");
      return { error: error?.message || "Failed to create report", status: 500 };
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "created_report",
      entity_type: "case",
      entity_id: caseId,
      details: { report_id: data.id, report_type: data.type, status: data.status },
    });

    return { data: { message: "Report created successfully", report: data } };
  } catch (err) {
    captureServiceError(err, "createReportService");
    return { error: "An unexpected error occurred while creating report", status: 500 };
  }
};

export const updateReportService = async (
  supabase: SupabaseClient,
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized, report } = await verifyReportAccess(supabase, userId, reportId);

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
    }

    const { authorized, report } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    if (report.status === "signed") {
      return { error: "Cannot edit signed report", status: 403 };
    }

    const updates: any = {
      last_edited_by: userId,
      last_edited_at: new Date().toISOString(),
    };

    if (body.clinicalIndication !== undefined) updates.clinical_indication = body.clinicalIndication;
    if (body.content !== undefined)            updates.content             = body.content;
    if (body.impression !== undefined)         updates.impression          = body.impression;
    if (body.description !== undefined)        updates.description         = body.description;

    const { data, error } = await supabase
      .from("case_reports")
      .update(updates)
      .eq("id", reportId)
      .select("*")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "updateReportService");
      return { error: error?.message || "Failed to update report", status: 500 };
    }

    return { data: { message: "Report updated successfully", report: data } };
  } catch (err) {
    captureServiceError(err, "updateReportService");
    return { error: "An unexpected error occurred while updating report", status: 500 };
  }
};

export const updateReportStatusService = async (
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
  status: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized, report } = await verifyReportAccess(supabase, userId, reportId);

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
    }

    const { authorized, report } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized || !report) {
      return { error: "Report not found", status: 404 };
    }

    const updates: any = {
      status,
      last_edited_by: userId,
      last_edited_at: new Date().toISOString(),
    };

    if (status === "signed") {
      updates.signed_at = new Date().toISOString();
      updates.signed_by = userId;
    }

    const { data, error } = await supabase
      .from("case_reports")
      .update(updates)
      .eq("id", reportId)
      .select("*")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "updateReportStatusService");
      return { error: error?.message || "Failed to update status", status: 500 };
    }

    return { data: { message: "Report status updated", report: data } };
  } catch (err) {
    captureServiceError(err, "updateReportStatusService");
    return { error: "An unexpected error occurred while updating report status", status: 500 };
  }
};

export const addReportImageService = async (
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
  body: { imageUrl: string; caption?: string; isKeyImage: boolean },
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized } = await verifyReportAccess(supabase, userId, reportId);

      if (!authorized) {
        return { error: "Report not found", status: 404 };
      }

      const [inserted] = await db.insert(reportImages).values({
        reportId: reportId,
        imageUrl: body.imageUrl,
        caption: body.caption || null,
        isKeyImage: body.isKeyImage,
        createdBy: userId,
      }).returning();

      const mapped = {
        ...inserted,
        report_id: inserted.reportId,
        image_url: inserted.imageUrl,
        is_key_image: inserted.isKeyImage,
        created_by: inserted.createdBy,
        created_at: inserted.createdAt
      };

      return { data: { message: "Image added successfully", image: mapped } };
    }

    const { authorized } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    const { data, error } = await supabase
      .from("report_images")
      .insert({
        report_id: reportId,
        image_url: body.imageUrl,
        caption: body.caption || null,
        is_key_image: body.isKeyImage,
        created_by: userId,
      })
      .select("*")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "addReportImageService");
      return { error: error?.message || "Failed to add image", status: 500 };
    }

    return { data: { message: "Image added successfully", image: data } };
  } catch (err) {
    captureServiceError(err, "addReportImageService");
    return { error: "An unexpected error occurred while adding image", status: 500 };
  }
};

export const updateReportImageService = async (
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
  imageId: string,
  body: { caption?: string; displayOrder?: number; isKeyImage?: boolean },
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized } = await verifyReportAccess(supabase, userId, reportId);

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
        .update(reportImages)
        .set(updates)
        .where(and(
          eq(reportImages.id, imageId),
          eq(reportImages.reportId, reportId)
        ))
        .returning();

      if (!updated) {
        return { error: "Failed to update image", status: 500 };
      }

      const mapped = {
        ...updated,
        report_id: updated.reportId,
        image_url: updated.imageUrl,
        display_order: updated.displayOrder,
        is_key_image: updated.isKeyImage,
        created_by: updated.createdBy,
        created_at: updated.createdAt
      };

      return { data: { message: "Image updated successfully", image: mapped } };
    }

    const { authorized } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    const updates: any = {};
    if (body.caption !== undefined)       updates.caption       = body.caption;
    if (body.displayOrder !== undefined)  updates.display_order = body.displayOrder;
    if (body.isKeyImage !== undefined)    updates.is_key_image  = body.isKeyImage;

    if (Object.keys(updates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const { data, error } = await supabase
      .from("report_images")
      .update(updates)
      .eq("id", imageId)
      .eq("report_id", reportId)
      .select("*")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "updateReportImageService");
      return { error: error?.message || "Failed to update image", status: 500 };
    }

    return { data: { message: "Image updated successfully", image: data } };
  } catch (err) {
    captureServiceError(err, "updateReportImageService");
    return { error: "An unexpected error occurred while updating image", status: 500 };
  }
};

export const deleteReportImageService = async (
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
  imageId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized } = await verifyReportAccess(supabase, userId, reportId);

      if (!authorized) {
        return { error: "Report not found", status: 404 };
      }

      await db
        .delete(reportImages)
        .where(and(
          eq(reportImages.id, imageId),
          eq(reportImages.reportId, reportId)
        ));

      return { data: { message: "Image deleted successfully" } };
    }

    const { authorized } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    const { error } = await supabase
      .from("report_images")
      .delete()
      .eq("id", imageId)
      .eq("report_id", reportId);

    if (error) {
      captureServiceError(error, "deleteReportImageService");
      return { error: error.message || "Failed to delete image", status: 500 };
    }

    return { data: { message: "Image deleted successfully" } };
  } catch (err) {
    captureServiceError(err, "deleteReportImageService");
    return { error: "An unexpected error occurred while deleting image", status: 500 };
  }
};

export const reorderReportImagesService = async (
  supabase: SupabaseClient,
  userId: string,
  reportId: string,
  imageIds: string[],
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const { authorized } = await verifyReportAccess(supabase, userId, reportId);

      if (!authorized) {
        return { error: "Report not found", status: 404 };
      }

      const updates = imageIds.map((imageId, index) =>
        db
          .update(reportImages)
          .set({ displayOrder: index })
          .where(and(
            eq(reportImages.id, imageId),
            eq(reportImages.reportId, reportId)
          )),
      );

      await Promise.all(updates);

      return { data: { message: "Images reordered successfully" } };
    }

    const { authorized } = await verifyReportAccess(supabase, userId, reportId);

    if (!authorized) {
      return { error: "Report not found", status: 404 };
    }

    const updates = imageIds.map((imageId, index) =>
      supabase
        .from("report_images")
        .update({ display_order: index })
        .eq("id", imageId)
        .eq("report_id", reportId),
    );

    await Promise.all(updates);

    return { data: { message: "Images reordered successfully" } };
  } catch (err) {
    captureServiceError(err, "reorderReportImagesService");
    return { error: "An unexpected error occurred while reordering images", status: 500 };
  }
};