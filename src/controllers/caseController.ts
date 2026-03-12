import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  createCaseSchema,
  editCaseSchema,
  logVisitSchema,
  createReportSchema,
  createDocumentSchema,
  dailyCasesQuerySchema,
} from "../schemas/case";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  const errors = error.flatten().fieldErrors;
  return c.json({ error: "Validation failed", details: errors }, 400);
}

/**
 * Generate a sequential, organization-specific case number (e.g., ABC-101, ABC-102...)
 */
async function generateCaseNumber(supabase: any, organizationId: string): Promise<string> {
  // Derive a stable, organization-specific prefix from the organization name
  let orgPrefix = "UC";
  const { data: org } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", organizationId)
    .maybeSingle();

  if (org?.name) {
    const words = String(org.name)
      .split(/\s+/)
      .filter(Boolean);
    const initials = words.map((w: string) => w[0]?.toUpperCase() ?? "").join("");
    const sanitized =
      (initials || org.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3)).toUpperCase();
    if (sanitized) {
      orgPrefix = sanitized;
    }
  }

  const { data, error } = await supabase
    .from("cases")
    .select("case_number")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(50); // Fetch a reasonable chunk to find the absolute numeric max reliably

  if (error || !data || data.length === 0) {
    return `${orgPrefix}-101`; // First case for this organization starts at PREFIX-101
  }

  // Find the highest parsed numeric subset inside the "UC-" string
  let maxNum = 100; // Baseline before 101
  for (const row of data) {
    if (!row.case_number) continue;

    // Support "<PREFIX>-101", "UC-101", "101", etc.
    const cleanStr = String(row.case_number).replace(/[^0-9]/g, "");
    if (!cleanStr) continue;

    const num = parseInt(cleanStr, 10);
    if (!isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }

  return `${orgPrefix}-${maxNum + 1}`;
}

export const createCaseHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createCaseSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const {
      patientId,
      patient,
      serviceType,
      referredBy,
      attendingStaff,
      amount,
      paymentMode,
      caseDate,
    } = parsed.data;

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    // Look up user's organization
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", authedUser.id)
      .single();

    if (profileError || !profile?.organization_id) {
      return c.json({ error: profileError?.message ?? "Unable to resolve organization" }, 500);
    }

    // Both doctor and staff can create cases
    if (profile.role !== "doctor" && profile.role !== "staff" && profile.role !== "admin") {
      return c.json({ error: "Forbidden" }, 403);
    }

    let finalPatientId = patientId ?? null;

    // If patientId not provided, create a new patient record
    if (!finalPatientId && patient) {
      const { data: newPatient, error: patientError } = await supabase
        .from("patients")
        .insert({
          organization_id: profile.organization_id,
          name: patient.name,
          sex: patient.sex,
          date_of_birth: patient.dateOfBirth ?? null,
          age_years: patient.ageYears ?? null,
          age_months: patient.ageMonths ?? null,
          address_line_1: patient.addressLine1,
          address_line_2: patient.addressLine2 ?? null,
          address_line_3: patient.addressLine3 ?? null,
          area: patient.area ?? null,
          city: patient.city ?? null,
          pincode: patient.pincode ?? null,
          guardian_name: patient.guardianName,
          phone: patient.phone,
          alternate_phone: patient.alternatePhone ?? null,
          number_of_boys: patient.numberOfBoys ?? null,
          number_of_girls: patient.numberOfGirls ?? null,
          lmp: patient.lmp ?? null,
          pregnancy_weeks: patient.pregnancyWeeks ?? null,
          pregnancy_days: patient.pregnancyDays ?? null,
        })
        .select("id, name, sex, age_years, age_months, phone")
        .single();

      if (patientError || !newPatient) {
        console.error("createCase: patient insert error", patientError);
        return c.json({ error: patientError?.message ?? "Unable to create patient" }, 500);
      }

      finalPatientId = newPatient.id;
    }

    if (!finalPatientId) {
      return c.json({ error: "Unable to determine patient for this case" }, 400);
    }

    // Determine final amount (explicit or org default)
    let finalAmount = amount ?? null;

    if (finalAmount === null) {
      const { data: orgSettings, error: orgError } = await supabase
        .from("organization_settings")
        .select("xray_price, ct_price, mri_price, sonography_price, obs_sonography_price, default_price")
        .eq("organization_id", profile.organization_id)
        .single();

      if (orgError) {
        console.error("createCase: org settings error", orgError);
        return c.json({ error: "Organization pricing settings not configured" }, 500);
      }

      switch (serviceType) {
        case "X-Ray": finalAmount = orgSettings?.xray_price ?? null; break;
        case "C.T.": finalAmount = orgSettings?.ct_price ?? null; break;
        case "M.R.I.": finalAmount = orgSettings?.mri_price ?? null; break;
        case "Sonography": finalAmount = orgSettings?.sonography_price ?? null; break;
        case "Obs. Sonography": finalAmount = orgSettings?.obs_sonography_price ?? null; break;
        case "N.A.": finalAmount = orgSettings?.default_price ?? 0; break;
      }

      if (finalAmount === null) {
        return c.json({ error: "No default price configured for this service type." }, 400);
      }
    }

    let newCase = null;
    let caseError = null;

    // Retry loop to handle unexpected unique constraint collisions gracefully
    for (let attempts = 0; attempts < 3; attempts++) {
      const caseNumber = await generateCaseNumber(supabase, profile.organization_id);

      const insertData: any = {
        case_number: caseNumber,
        organization_id: profile.organization_id,
        patient_id: finalPatientId,
        service_type: serviceType,
        referred_by: referredBy,
        attending_staff: attendingStaff ?? null,
        amount: finalAmount,
        payment_mode: paymentMode,
      };

      if (caseDate) {
        insertData.created_at = new Date(caseDate).toISOString();
      }

      const { data: insertedCase, error: insertError } = await supabase
        .from("cases")
        .insert(insertData)
        .select("id, case_number, patient_id, service_type, referred_by, attending_staff, amount, payment_mode, created_at")
        .single();

      if (!insertError && insertedCase) {
        newCase = insertedCase;
        break;
      }

      caseError = insertError;
      // If it's not a unique constraint violation, break immediately
      if (insertError?.code !== '23505') { break; }
    }

    if (caseError || !newCase) {
      console.error("createCase: case insert error", caseError);
      // Rollback: delete the patient we just created to avoid orphan records
      if (!patientId && patient && finalPatientId) {
        await supabase.from("patients").delete().eq("id", finalPatientId);
      }
      return c.json({ error: caseError?.message ?? "Unable to create case" }, 500);
    }

    // Create initial payment record
    await supabase.from("case_payments").insert({
      case_id: newCase.id,
      amount: finalAmount,
      mode: paymentMode,
    });

    // Log the case creation gracefully
    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: authedUser.id,
      action: "created_case",
      entity_type: "case",
      entity_id: newCase.id,
      details: { patient_name: patient?.name || "Existing Patient" }
    });

    return c.json({ message: "Case created successfully", case: newCase }, 201);
  } catch (err) {
    console.error("createCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const editCaseHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = editCaseSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const updates: any = {};
    if (parsed.data.serviceType) updates.service_type = parsed.data.serviceType;
    if (parsed.data.referredBy) updates.referred_by = parsed.data.referredBy;
    if (parsed.data.attendingStaff !== undefined) updates.attending_staff = parsed.data.attendingStaff;
    if (parsed.data.amount !== undefined) updates.amount = parsed.data.amount;
    if (parsed.data.paymentMode) updates.payment_mode = parsed.data.paymentMode;

    if (Object.keys(updates).length === 0) {
      return c.json({ error: "No fields to update" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    const { data, error } = await supabase
      .from("cases")
      .update(updates)
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false)
      .select("id, case_number, service_type, referred_by, attending_staff, amount, payment_mode, created_at")
      .single();

    if (error || !data) {
      console.error("editCase: update error", error);
      return c.json({ error: error?.message ?? "Unable to update case" }, 500);
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: authedUser.id,
      action: "edited_case",
      entity_type: "case",
      entity_id: caseId,
      details: { updates: Object.keys(updates) }
    });

    return c.json({ message: "Case updated successfully", case: data });
  } catch (err) {
    console.error("editCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteCaseHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Soft delete
    const { data, error } = await supabase
      .from("cases")
      .update({ is_deleted: true })
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .select("id, case_number")
      .single();

    if (error || !data) {
      console.error("deleteCase: error", error);
      return c.json({ error: error?.message ?? "Unable to delete case" }, 500);
    }

    return c.json({ message: "Case deleted successfully", case: data });
  } catch (err) {
    console.error("deleteCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const logVisitHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = logVisitSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { visitDate, notes, amount, paymentMode } = parsed.data;
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return c.json({ error: "Case not found" }, 404);
    }

    const effectiveVisitDate = visitDate ?? new Date().toISOString();

    // Create visit record
    const { data: visit, error: visitError } = await supabase
      .from("case_visits")
      .insert({
        case_id: caseId,
        visited_at: effectiveVisitDate,
        notes,
        amount: amount ?? null,
        payment_mode: paymentMode ?? null,
      })
      .select("id, case_id, visited_at, notes, amount, payment_mode")
      .single();

    if (visitError || !visit) {
      console.error("logVisit: insert error", visitError);
      return c.json({ error: visitError?.message ?? "Unable to log visit" }, 500);
    }

    // If amount/payment provided, also create a payment record
    if (amount && paymentMode) {
      await supabase.from("case_payments").insert({
        case_id: caseId,
        amount,
        mode: paymentMode,
        paid_at: effectiveVisitDate,
      });
    }

    return c.json({ message: "Visit logged successfully", visit }, 201);
  } catch (err) {
    console.error("logVisit handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createReportHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { type, content, description, imageUrl, reportType } = parsed.data;
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return c.json({ error: "Case not found" }, 404);
    }

    const finalDescription = reportType ? (description ? `${reportType}: ${description}` : reportType) : (description ?? null);

    // Explicitly fallback the enum type column to "other" if missing (satisfies case_reports strict enum)
    const finalType = type || "other";

    const { data, error } = await supabase
      .from("case_reports")
      .insert({
        case_id: caseId,
        type: finalType,
        content: content ?? null,
        description: finalDescription,
        image_url: imageUrl ?? null,
      })
      .select("id, case_id, type, content, description, image_url, created_at")
      .single();

    if (error || !data) {
      console.error("createReport: insert error", error);
      return c.json({ error: error?.message ?? "Unable to add report" }, 500);
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: authedUser.id,
      action: "added_report",
      entity_type: "case",
      entity_id: caseId,
      details: { report_type: finalType, description: finalDescription }
    });

    return c.json({ message: "Report added successfully", report: data }, 201);
  } catch (err) {
    console.error("createReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const doctorDailyCasesHandler = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = dailyCasesQuerySchema.safeParse({ date: query.date });

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const today = new Date();
    const dateStr = parsed.data.date ?? today.toISOString().slice(0, 10);

    const start = new Date(dateStr + "T00:00:00.000Z").toISOString();
    const end = new Date(dateStr + "T23:59:59.999Z").toISOString();

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    const { data, error } = await supabase
      .from("cases")
      .select(`
        id,
        case_number,
        patient_id,
        service_type,
        referred_by,
        attending_staff,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id, name, sex, age_years, age_months, phone, 
          address_line_1, city, guardian_name
        )
      `)
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false)
      .gte("created_at", start)
      .lte("created_at", end)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("doctorDailyCases: query error", error);
      return c.json({ error: error.message ?? "Unable to fetch daily cases" }, 500);
    }

    return c.json({ date: dateStr, cases: data ?? [] });
  } catch (err) {
    console.error("doctorDailyCases handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Get full details of a single case including patient, reports, and visits.
 */
export const getCaseDetailHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    const { data: caseData, error } = await supabase
      .from("cases")
      .select(`
        id,
        case_number,
        organization_id,
        patient_id,
        service_type,
        referred_by,
        attending_staff,
        amount,
        payment_mode,
        is_deleted,
        created_at,
        updated_at,
        patient:patients (
          id, name, sex, date_of_birth, age_years, age_months,
          address_line_1, address_line_2, area, city, pincode,
          guardian_name, phone, alternate_phone,
          number_of_boys, number_of_girls, lmp, pregnancy_weeks, pregnancy_days
        )
      `)
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (error || !caseData) {
      return c.json({ error: "Case not found" }, 404);
    }

    // Get reports
    const { data: reports } = await supabase
      .from("case_reports")
      .select("id, description, image_url, created_at, updated_at")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    // Get visits
    const { data: visits } = await supabase
      .from("case_visits")
      .select("id, visit_date, notes, created_at")
      .eq("case_id", caseId)
      .order("visit_date", { ascending: false });

    // Get report documents
    const { data: documents } = await supabase
      .from("report_documents")
      .select("id, case_id, file_url, file_name, file_type, notes, created_at")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    if ((profile as any).role === "doctor") {
      const patientData: any = Array.isArray(caseData.patient) ? caseData.patient[0] : caseData.patient;

      await supabase.from("activity_logs").insert({
        organization_id: profile.organization_id,
        user_id: authedUser.id,
        action: "viewed_case",
        entity_type: "case",
        entity_id: caseId,
        details: { patient_name: patientData?.name || "Unknown Patient" }
      });
    }

    return c.json({
      case: caseData,
      reports: reports ?? [],
      visits: visits ?? [],
      documents: documents ?? [],
    });
  } catch (err) {
    console.error("getCaseDetail handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};


/**
 * List all cases for the organization with search + pagination.
 * Query params: q (search patient name / case number), page (1-indexed), limit (default 10)
 */
export const listAllCasesHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Unable to resolve organization" }, 500);
    }

    const q = c.req.query("q")?.trim() || "";
    const page = Math.max(1, Number(c.req.query("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") || 10)));
    const offset = (page - 1) * limit;

    // Build a base query
    let query = supabase
      .from("cases")
      .select(`
        id,
        case_number,
        patient_id,
        service_type,
        referred_by,
        attending_staff,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id, name, sex, age_years, age_months, phone,
          address_line_1, city, guardian_name
        )
      `, { count: "exact" })
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false);

    // Apply search filter
    if (q) {
      // Search by case number or patient name
      query = query.or(`case_number.ilike.%${q}%,patient.name.ilike.%${q}%`);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error("listAllCases: query error", error);

      // If the .or with foreign table fails, do a simpler query
      if (q) {
        const { data: simpleData, count: simpleCount, error: simpleError } = await supabase
          .from("cases")
          .select(`
            id,
            case_number,
            patient_id,
            service_type,
            referred_by,
            attending_staff,
            amount,
            payment_mode,
            created_at,
            patient:patients (
              id, name, sex, age_years, age_months, phone,
              address_line_1, city, guardian_name
            )
          `, { count: "exact" })
          .eq("organization_id", profile.organization_id)
          .eq("is_deleted", false)
          .ilike("case_number", `%${q}%`)
          .order("created_at", { ascending: false })
          .range(offset, offset + limit - 1);

        if (simpleError) {
          return c.json({ error: simpleError.message }, 500);
        }

        return c.json({
          cases: simpleData ?? [],
          total: simpleCount ?? 0,
          page,
          limit,
          totalPages: Math.ceil((simpleCount ?? 0) / limit),
        });
      }

      return c.json({ error: error.message }, 500);
    }

    return c.json({
      cases: data ?? [],
      total: count ?? 0,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit),
    });
  } catch (err) {
    console.error("listAllCases handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteReportHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");
    if (!caseId || !reportId) return c.json({ error: "caseId and reportId are required" }, 400);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization before deleting report
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return c.json({ error: "Case not found" }, 404);
    }

    const { error } = await supabase
      .from("case_reports")
      .delete()
      .eq("id", reportId)
      .eq("case_id", caseId);

    if (error) {
      console.error("deleteReport error:", error);
      return c.json({ error: error.message || "Failed to delete report" }, 500);
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: authedUser.id,
      action: "deleted_report",
      entity_type: "case",
      entity_id: caseId,
      details: { report_id: reportId }
    });

    return c.json({ message: "Report deleted successfully" });
  } catch (err) {
    console.error("deleteReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createDocumentHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    if (!caseId) return c.json({ error: "caseId is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    const parsed = createDocumentSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { fileUrl, fileName, fileType, notes } = parsed.data;
    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) return c.json({ error: "Organization not found" }, 403);

    // Verify case belongs to org
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) return c.json({ error: "Case not found" }, 404);

    const { data, error } = await supabase
      .from("report_documents")
      .insert({
        case_id: caseId,
        file_url: fileUrl,
        file_name: fileName,
        file_type: fileType || "other",
        notes: notes || null
      })
      .select("id, case_id, file_url, file_name, file_type, notes, created_at")
      .single();

    if (error || !data) {
      console.error("createDocument insert error:", error);
      return c.json({ error: error?.message || "Failed to create document" }, 500);
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: authedUser.id,
      action: "added_document",
      entity_type: "case",
      entity_id: caseId,
      details: { file_name: fileName }
    });

    return c.json({ message: "Document added successfully", document: data }, 201);
  } catch (err) {
    console.error("createDocument handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteDocumentHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const documentId = c.req.param("documentId");
    if (!caseId || !documentId) return c.json({ error: "caseId and documentId are required" }, 400);

    const supabase = getSupabaseAdmin(c.env);
    const authedUser = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (!profile?.organization_id) return c.json({ error: "Organization not found" }, 403);

    // Verify case belongs to organization before deleting document
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) return c.json({ error: "Case not found" }, 404);

    const { error } = await supabase
      .from("report_documents")
      .delete()
      .eq("id", documentId)
      .eq("case_id", caseId);

    if (error) {
      console.error("deleteDocument error:", error);
      return c.json({ error: error.message || "Failed to delete document" }, 500);
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: authedUser.id,
      action: "deleted_document",
      entity_type: "case",
      entity_id: caseId,
      details: { document_id: documentId }
    });

    return c.json({ message: "Document deleted successfully" });
  } catch (err) {
    console.error("deleteDocument handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

