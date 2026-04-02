import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";

/**
 * Generate a sequential, organization-specific case number (e.g., ABC-101, ABC-102...)
 */
async function generateCaseNumber(supabase: SupabaseClient, organizationId: string): Promise<string> {
  try {
    let orgPrefix = "UC";
    const { data: org } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", organizationId)
      .maybeSingle();

    if (org?.name) {
      const words = String(org.name).split(/\s+/).filter(Boolean);
      const initials = words.map((w: string) => w[0]?.toUpperCase() ?? "").join("");
      const sanitized = (
        initials || org.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3)
      ).toUpperCase();
      if (sanitized) orgPrefix = sanitized;
    }

    const { data, error } = await supabase
      .from("cases")
      .select("case_number")
      .eq("organization_id", organizationId);

    if (error || !data || data.length === 0) {
      return `${orgPrefix}-101`;
    }

    let maxNum = 100;
    for (const row of data) {
      if (!row.case_number) continue;
      const cleanStr = String(row.case_number).replace(/[^0-9]/g, "");
      if (!cleanStr) continue;
      const num = parseInt(cleanStr, 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }

    return `${orgPrefix}-${maxNum + 1}`;
  } catch (err) {
    captureServiceError(err, "generateCaseNumber");
    throw err;
  }
}

export const createCaseService = async (
  supabase: SupabaseClient,
  userId: string,
  body: any,
) => {
  try {
    // ── Resolve profile ──────────────────────────────────────────────────────
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      captureServiceError(profileError, "createCaseService", { step: "resolveProfile" });
      return { error: profileError?.message ?? "Unable to resolve organization", status: 500 };
    }

    if (profile.role !== "doctor" && profile.role !== "staff" && profile.role !== "admin") {
      return { error: "Forbidden", status: 403 };
    }

    // ── Business logic ───────────────────────────────────────────────────────
    const {
      patientId,
      patient,
      serviceType,
      referredBy,
      attendingStaff,
      amount,
      paymentMode,
      caseDate,
    } = body;

    let finalPatientId = patientId ?? null;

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
        captureServiceError(patientError, "createCaseService", { step: "patientInsert" });
        return { error: patientError?.message ?? "Unable to create patient", status: 500 };
      }

      finalPatientId = newPatient.id;
    }

    if (!finalPatientId) {
      return { error: "Unable to determine patient for this case", status: 400 };
    }

    let finalAmount = amount ?? null;

    if (finalAmount === null) {
      const { data: orgSettings, error: orgError } = await supabase
        .from("organization_settings")
        .select("xray_price, ct_price, mri_price, sonography_price, obs_sonography_price, default_price")
        .eq("organization_id", profile.organization_id)
        .single();

      if (orgError) {
        captureServiceError(orgError, "createCaseService", { step: "orgSettings" });
        return { error: "Organization pricing settings not configured", status: 500 };
      }

      switch (serviceType) {
        case "X-Ray":           finalAmount = orgSettings?.xray_price          ?? null; break;
        case "C.T.":            finalAmount = orgSettings?.ct_price             ?? null; break;
        case "M.R.I.":          finalAmount = orgSettings?.mri_price            ?? null; break;
        case "Sonography":      finalAmount = orgSettings?.sonography_price     ?? null; break;
        case "Obs. Sonography": finalAmount = orgSettings?.obs_sonography_price ?? null; break;
        case "N.A.":            finalAmount = orgSettings?.default_price        ?? 0;    break;
      }

      if (finalAmount === null) {
        return { error: "No default price configured for this service type.", status: 400 };
      }
    }

    let newCase = null;
    let caseError = null;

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
      if (insertError?.code !== '23505') { break; }
    }

    if (caseError || !newCase) {
      captureServiceError(caseError, "createCaseService", { step: "caseInsert" });
      if (!patientId && patient && finalPatientId) {
        await supabase.from("patients").delete().eq("id", finalPatientId);
      }
      return { error: caseError?.message ?? "Unable to create case", status: 500 };
    }

    await supabase.from("case_payments").insert({
      case_id: newCase.id,
      amount: finalAmount,
      mode: paymentMode,
    });

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "created_case",
      entity_type: "case",
      entity_id: newCase.id,
      details: { patient_name: patient?.name || "Existing Patient" }
    });

    return { data: newCase };
  } catch (err) {
    captureServiceError(err, "createCaseService");
    return { error: "An unexpected error occurred while creating the case", status: 500 };
  }
};

export const editCaseService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  body: any,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const updates: any = {};
    if (body.serviceType)                  updates.service_type    = body.serviceType;
    if (body.referredBy)                   updates.referred_by     = body.referredBy;
    if (body.attendingStaff !== undefined) updates.attending_staff = body.attendingStaff;
    if (body.amount !== undefined)         updates.amount          = body.amount;
    if (body.paymentMode)                  updates.payment_mode    = body.paymentMode;

    if (Object.keys(updates).length === 0) {
      return { error: "No fields to update", status: 400 };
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
      captureServiceError(error, "editCaseService");
      return { error: error?.message ?? "Unable to update case", status: 500 };
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "edited_case",
      entity_type: "case",
      entity_id: caseId,
      details: { updates: Object.keys(updates) }
    });

    return { data };
  } catch (err) {
    captureServiceError(err, "editCaseService");
    return { error: "An unexpected error occurred while editing the case", status: 500 };
  }
};

export const deleteCaseService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data, error } = await supabase
      .from("cases")
      .update({ is_deleted: true })
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .select("id, case_number")
      .single();

    if (error || !data) {
      captureServiceError(error, "deleteCaseService");
      return { error: error?.message ?? "Unable to delete case", status: 500 };
    }

    return { data };
  } catch (err) {
    captureServiceError(err, "deleteCaseService");
    return { error: "An unexpected error occurred while deleting the case", status: 500 };
  }
};

export const logVisitService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  body: any,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { visitDate, notes, amount, paymentMode } = body;

    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const effectiveVisitDate = visitDate ?? new Date().toISOString();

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
      captureServiceError(visitError, "logVisitService");
      return { error: visitError?.message ?? "Unable to log visit", status: 500 };
    }

    if (amount && paymentMode) {
      await supabase.from("case_payments").insert({
        case_id: caseId,
        amount,
        mode: paymentMode,
        paid_at: effectiveVisitDate,
      });
    }

    return { data: visit };
  } catch (err) {
    captureServiceError(err, "logVisitService");
    return { error: "An unexpected error occurred while logging the visit", status: 500 };
  }
};

export const createReportService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  body: any,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const { type, content, description, imageUrl, reportType } = body;

    const finalDescription = reportType ? (description ? `${reportType}: ${description}` : reportType) : (description ?? null);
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
      captureServiceError(error, "createReportService");
      return { error: error?.message ?? "Unable to add report", status: 500 };
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "added_report",
      entity_type: "case",
      entity_id: caseId,
      details: { report_type: finalType, description: finalDescription }
    });

    return { data };
  } catch (err) {
    captureServiceError(err, "createReportService");
    return { error: "An unexpected error occurred while creating the report", status: 500 };
  }
};

export const getDailyCasesService = async (
  supabase: SupabaseClient,
  userId: string,
  dateStr: string,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    // Use IST (+05:30) for daily case queries to align with organization dashboard
    const start = dateStr + "T00:00:00.000+05:30";
    const end   = dateStr + "T23:59:59.999+05:30";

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
      captureServiceError(error, "getDailyCasesService");
      return { error: error.message ?? "Unable to fetch daily cases", status: 500 };
    }

    return { data: data ?? [] };
  } catch (err) {
    captureServiceError(err, "getDailyCasesService");
    return { error: "An unexpected error occurred while fetching daily cases", status: 500 };
  }
};

export const getCaseDetailService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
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
      return { error: "Case not found", status: 404 };
    }

    const { data: reports } = await supabase
      .from("case_reports")
      .select("id, description, image_url, created_at, updated_at")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    const { data: visits } = await supabase
      .from("case_visits")
      .select("id, visit_date, notes, created_at")
      .eq("case_id", caseId)
      .order("visit_date", { ascending: false });

    const { data: documents } = await supabase
      .from("report_documents")
      .select("id, case_id, file_url, file_name, file_type, notes, created_at")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    if ((profile as any).role === "doctor") {
      const patientData: any = Array.isArray(caseData.patient) ? caseData.patient[0] : caseData.patient;

      await supabase.from("activity_logs").insert({
        organization_id: profile.organization_id,
        user_id: userId,
        action: "viewed_case",
        entity_type: "case",
        entity_id: caseId,
        details: { patient_name: patientData?.name || "Unknown Patient" }
      });
    }

    return {
      data: {
        case: caseData,
        reports:   reports   ?? [],
        visits:    visits    ?? [],
        documents: documents ?? [],
      }
    };
  } catch (err) {
    captureServiceError(err, "getCaseDetailService");
    return { error: "An unexpected error occurred while fetching the case", status: 500 };
  }
};

export const listAllCasesService = async (
  supabase: SupabaseClient,
  userId: string,
  q: string,
  page: number,
  limit: number,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const offset = (page - 1) * limit;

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

    if (q) {
      query = query.or(`case_number.ilike.%${q}%,patient.name.ilike.%${q}%`);
    }

    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {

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
          captureServiceError(simpleError, "listAllCasesService", { step: "fallbackQuery" });
          return { error: simpleError.message, status: 500 };
        }

        return {
          data: {
            cases:      simpleData  ?? [],
            total:      simpleCount ?? 0,
            page,
            limit,
            totalPages: Math.ceil((simpleCount ?? 0) / limit),
          }
        };
      }

      captureServiceError(error, "listAllCasesService");
      return { error: error.message, status: 500 };
    }

    return {
      data: {
        cases:      data  ?? [],
        total:      count ?? 0,
        page,
        limit,
        totalPages: Math.ceil((count ?? 0) / limit),
      }
    };
  } catch (err) {
    captureServiceError(err, "listAllCasesService");
    return { error: "An unexpected error occurred while listing cases", status: 500 };
  }
};

export const deleteReportService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  reportId: string,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const { error } = await supabase
      .from("case_reports")
      .delete()
      .eq("id", reportId)
      .eq("case_id", caseId);

    if (error) {
      captureServiceError(error, "deleteReportService");
      return { error: error.message || "Failed to delete report", status: 500 };
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "deleted_report",
      entity_type: "case",
      entity_id: caseId,
      details: { report_id: reportId }
    });

    return { data: null };
  } catch (err) {
    captureServiceError(err, "deleteReportService");
    return { error: "An unexpected error occurred while deleting the report", status: 500 };
  }
};

export const createDocumentService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  body: any,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const { fileUrl, fileName, fileType, notes } = body;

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
      captureServiceError(error, "createDocumentService");
      return { error: error?.message || "Failed to create document", status: 500 };
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "added_document",
      entity_type: "case",
      entity_id: caseId,
      details: { file_name: fileName }
    });

    return { data };
  } catch (err) {
    captureServiceError(err, "createDocumentService");
    return { error: "An unexpected error occurred while creating the document", status: 500 };
  }
};

export const deleteDocumentService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  documentId: string,
) => {
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const { error } = await supabase
      .from("report_documents")
      .delete()
      .eq("id", documentId)
      .eq("case_id", caseId);

    if (error) {
      captureServiceError(error, "deleteDocumentService");
      return { error: error.message || "Failed to delete document", status: 500 };
    }

    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "deleted_document",
      entity_type: "case",
      entity_id: caseId,
      details: { document_id: documentId }
    });

    return { data: null };
  } catch (err) {
    captureServiceError(err, "deleteDocumentService");
    return { error: "An unexpected error occurred while deleting the document", status: 500 };
  }
};