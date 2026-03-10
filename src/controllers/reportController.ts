import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { z } from "zod";

type AppContext = Context<AppBindings>;

// ============================================================================
// Validation Schemas
// ============================================================================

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

// ============================================================================
// Helper Functions
// ============================================================================

async function verifyReportAccess(
  supabase: any,
  userId: string,
  reportId: string
): Promise<{ authorized: boolean; organizationId?: string; report?: any }> {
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

// ============================================================================
// Report CRUD Handlers
// ============================================================================

/**
 * List all reports for a case
 * GET /api/cases/:caseId/reports
 */
export const listReportsHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization
    const { data: caseData } = await supabase
      .from("cases")
      .select("id, organization_id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!caseData) {
      return c.json({ error: "Case not found" }, 404);
    }

    // Get all reports with image count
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
      console.error("listReports error:", error);
      return c.json({ error: error.message }, 500);
    }

    // Get image counts for each report
    const reportsWithCounts = await Promise.all(
      (reports || []).map(async (report) => {
        const { count } = await supabase
          .from("report_images")
          .select("id", { count: "exact", head: true })
          .eq("report_id", report.id);

        return {
          ...report,
          imageCount: count || 0,
        };
      })
    );

    return c.json({ reports: reportsWithCounts });
  } catch (err) {
    console.error("listReports handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Get single report with all images
 * GET /api/cases/:caseId/reports/:reportId
 */
export const getReportHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return c.json({ error: "caseId and reportId are required" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized, report } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized || !report) {
      return c.json({ error: "Report not found" }, 404);
    }

    // Get all images for this report
    const { data: images } = await supabase
      .from("report_images")
      .select("id, image_url, caption, display_order, is_key_image, created_at")
      .eq("report_id", reportId)
      .order("display_order");

    // Get patient data
    const { data: patient } = await supabase
      .from("patients")
      .select("*")
      .eq("id", report.case.patient_id)
      .single();

    return c.json({
      report: {
        ...report,
        images: images || [],
        patient,
      },
    });
  } catch (err) {
    console.error("getReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Create new report
 * POST /api/cases/:caseId/reports
 */
export const createReportHandlerNew = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);

    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        400
      );
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization
    const { data: caseData } = await supabase
      .from("cases")
      .select("id, organization_id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!caseData) {
      return c.json({ error: "Case not found" }, 404);
    }

    const { data, error } = await supabase
      .from("case_reports")
      .insert({
        case_id: caseId,
        type: parsed.data.type,
        clinical_indication: parsed.data.clinicalIndication || null,
        content: parsed.data.content || null,
        impression: parsed.data.impression || null,
        status: parsed.data.status,
        last_edited_by: user.id,
        last_edited_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error || !data) {
      console.error("createReport error:", error);
      return c.json({ error: error?.message || "Failed to create report" }, 500);
    }

    // Log activity
    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: user.id,
      action: "created_report",
      entity_type: "case",
      entity_id: caseId,
      details: { report_id: data.id, report_type: data.type, status: data.status },
    });

    return c.json({ message: "Report created successfully", report: data }, 201);
  } catch (err) {
    console.error("createReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Update report (edit)
 * PUT /api/cases/:caseId/reports/:reportId
 */
export const updateReportHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return c.json({ error: "caseId and reportId are required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateReportSchema.safeParse(json);

    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        400
      );
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized, report } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized || !report) {
      return c.json({ error: "Report not found" }, 404);
    }

    // Check if report is signed (locked)
    if (report.status === "signed") {
      return c.json({ error: "Cannot edit signed report" }, 403);
    }

    const updates: any = {
      last_edited_by: user.id,
      last_edited_at: new Date().toISOString(),
    };

    if (parsed.data.clinicalIndication !== undefined) {
      updates.clinical_indication = parsed.data.clinicalIndication;
    }
    if (parsed.data.content !== undefined) {
      updates.content = parsed.data.content;
    }
    if (parsed.data.impression !== undefined) {
      updates.impression = parsed.data.impression;
    }
    if (parsed.data.description !== undefined) {
      updates.description = parsed.data.description;
    }

    const { data, error } = await supabase
      .from("case_reports")
      .update(updates)
      .eq("id", reportId)
      .select("*")
      .single();

    if (error || !data) {
      console.error("updateReport error:", error);
      return c.json({ error: error?.message || "Failed to update report" }, 500);
    }

    return c.json({ message: "Report updated successfully", report: data });
  } catch (err) {
    console.error("updateReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Update report status (draft → final → signed)
 * PATCH /api/cases/:caseId/reports/:reportId/status
 */
export const updateReportStatusHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return c.json({ error: "caseId and reportId are required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateReportStatusSchema.safeParse(json);

    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        400
      );
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized, report } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized || !report) {
      return c.json({ error: "Report not found" }, 404);
    }

    const updates: any = {
      status: parsed.data.status,
      last_edited_by: user.id,
      last_edited_at: new Date().toISOString(),
    };

    // If signing, add signature info
    if (parsed.data.status === "signed") {
      updates.signed_at = new Date().toISOString();
      updates.signed_by = user.id;
    }

    const { data, error } = await supabase
      .from("case_reports")
      .update(updates)
      .eq("id", reportId)
      .select("*")
      .single();

    if (error || !data) {
      console.error("updateReportStatus error:", error);
      return c.json({ error: error?.message || "Failed to update status" }, 500);
    }

    return c.json({ message: "Report status updated", report: data });
  } catch (err) {
    console.error("updateReportStatus handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

// ============================================================================
// Report Image Handlers
// ============================================================================

/**
 * Add image to report
 * POST /api/reports/:reportId/images
 */
export const addReportImageHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    if (!reportId) return c.json({ error: "reportId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = addImageSchema.safeParse(json);

    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        400
      );
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized) {
      return c.json({ error: "Report not found" }, 404);
    }

    const { data, error } = await supabase
      .from("report_images")
      .insert({
        report_id: reportId,
        image_url: parsed.data.imageUrl,
        caption: parsed.data.caption || null,
        is_key_image: parsed.data.isKeyImage,
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error || !data) {
      console.error("addReportImage error:", error);
      return c.json({ error: error?.message || "Failed to add image" }, 500);
    }

    return c.json({ message: "Image added successfully", image: data }, 201);
  } catch (err) {
    console.error("addReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Update image (caption, order, key status)
 * PUT /api/reports/:reportId/images/:imageId
 */
export const updateReportImageHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    const imageId = c.req.param("imageId");

    if (!reportId || !imageId) {
      return c.json({ error: "reportId and imageId are required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = updateImageSchema.safeParse(json);

    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        400
      );
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized) {
      return c.json({ error: "Report not found" }, 404);
    }

    const updates: any = {};
    if (parsed.data.caption !== undefined) updates.caption = parsed.data.caption;
    if (parsed.data.displayOrder !== undefined) updates.display_order = parsed.data.displayOrder;
    if (parsed.data.isKeyImage !== undefined) updates.is_key_image = parsed.data.isKeyImage;

    if (Object.keys(updates).length === 0) {
      return c.json({ error: "No fields to update" }, 400);
    }

    const { data, error } = await supabase
      .from("report_images")
      .update(updates)
      .eq("id", imageId)
      .eq("report_id", reportId)
      .select("*")
      .single();

    if (error || !data) {
      console.error("updateReportImage error:", error);
      return c.json({ error: error?.message || "Failed to update image" }, 500);
    }

    return c.json({ message: "Image updated successfully", image: data });
  } catch (err) {
    console.error("updateReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Delete image from report
 * DELETE /api/reports/:reportId/images/:imageId
 */
export const deleteReportImageHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    const imageId = c.req.param("imageId");

    if (!reportId || !imageId) {
      return c.json({ error: "reportId and imageId are required" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized) {
      return c.json({ error: "Report not found" }, 404);
    }

    const { error } = await supabase
      .from("report_images")
      .delete()
      .eq("id", imageId)
      .eq("report_id", reportId);

    if (error) {
      console.error("deleteReportImage error:", error);
      return c.json({ error: error.message || "Failed to delete image" }, 500);
    }

    return c.json({ message: "Image deleted successfully" });
  } catch (err) {
    console.error("deleteReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Reorder images
 * POST /api/reports/:reportId/images/reorder
 */
export const reorderReportImagesHandler = async (c: AppContext) => {
  try {
    const reportId = c.req.param("reportId");
    if (!reportId) return c.json({ error: "reportId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = reorderImagesSchema.safeParse(json);

    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        400
      );
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { authorized } = await verifyReportAccess(supabase, user.id, reportId);

    if (!authorized) {
      return c.json({ error: "Report not found" }, 404);
    }

    // Update display_order for each image
    const updates = parsed.data.imageIds.map((imageId, index) =>
      supabase
        .from("report_images")
        .update({ display_order: index })
        .eq("id", imageId)
        .eq("report_id", reportId)
    );

    await Promise.all(updates);

    return c.json({ message: "Images reordered successfully" });
  } catch (err) {
    console.error("reorderReportImages handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
