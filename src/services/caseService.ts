import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import {
  profiles,
  organizations,
  cases as casesSchema,
  patients as patientsSchema,
  organizationSettings,
  casePayments,
  activityLogs,
  caseVisits,
  caseReports,
  reportDocuments
} from "../db/schema";
import { eq, and, desc, sql, ilike, gte, lte, or, isNull } from "drizzle-orm";
import { createOrgRepository, withOrgFilter } from "../db/repository";

/**
 * Generate a sequential, organization-specific case number (e.g., ABC-101, ABC-102...)
 */
async function generateCaseNumber(supabase: SupabaseClient, organizationId: string): Promise<string> {
  try {
    const env = (supabase as any).env;
    let orgPrefix = "UC";

    // ── Get Org Prefix ──────────────────────────────────────────────────────
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const org = await db.query.organizations.findFirst({
        where: eq(organizations.id, organizationId),
        columns: { name: true }
      });
      if (org?.name) {
        const words = String(org.name).split(/\s+/).filter(Boolean);
        const initials = words.map((w: string) => w[0]?.toUpperCase() ?? "").join("");
        const sanitized = (initials || org.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3)).toUpperCase();
        if (sanitized) orgPrefix = sanitized;
      }
    } else {
      const { data: org } = await supabase.from("organizations").select("name").eq("id", organizationId).maybeSingle();
      if (org?.name) {
        const words = String(org.name).split(/\s+/).filter(Boolean);
        const initials = words.map((w: string) => w[0]?.toUpperCase() ?? "").join("");
        const sanitized = (initials || org.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3)).toUpperCase();
        if (sanitized) orgPrefix = sanitized;
      }
    }

    // ── Get Next Number ─────────────────────────────────────────────────────
    let maxNum = 100;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const db = createOrgRepository(organizationId, baseDb);
      const results = await db.query.cases.findMany({
        columns: { caseNumber: true }
      });
      for (const row of results) {
        if (!row.caseNumber) continue;
        const cleanStr = String(row.caseNumber).replace(/[^0-9]/g, "");
        const num = parseInt(cleanStr, 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    } else {
      const { data } = await supabase.from("cases").select("case_number").eq("organization_id", organizationId);
      if (data) {
        for (const row of data) {
          if (!row.case_number) continue;
          const cleanStr = String(row.case_number).replace(/[^0-9]/g, "");
          const num = parseInt(cleanStr, 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      }
    }

    return `${orgPrefix}-${maxNum + 1}`;
  } catch (err) {
    captureServiceError(err, "generateCaseNumber");
    throw err;
  }
}

/** Convert a string/Date input to a Date object, or null if empty/invalid */
function toSafeDate(val: string | Date | null | undefined): Date | null {
  if (!val) return null;
  const d = new Date(val as any);
  return isNaN(d.getTime()) ? null : d;
}

export const createCaseService = async (
  supabase: SupabaseClient,
  userId: string,
  body: any,
) => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);

      // ── Resolve profile ────────────────────────────────────────────────────
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true, role: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      // Create scoped repository
      const db = createOrgRepository(profileData.organizationId, baseDb);

      const allowedRoles = ["doctor", "staff", "admin"];
      if (!allowedRoles.includes(profileData.role || "")) {
        return { error: "Forbidden", status: 403 };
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
      } = body;

      let finalPatientId = patientId ?? null;

      // ── Handle Patient ─────────────────────────────────────────────────────
      if (!finalPatientId && patient) {
        try {
          const [newPatient] = await db.insert(patientsSchema).values({
            name: patient.name,
            sex: patient.sex,
            dateOfBirth: toSafeDate(patient.dateOfBirth),
            ageYears: patient.ageYears ?? null,
            ageMonths: patient.ageMonths ?? null,
            addressLine1: patient.addressLine1,
            addressLine2: patient.addressLine2 ?? null,
            addressLine3: patient.addressLine3 ?? null,
            area: patient.area ?? null,
            city: patient.city ?? null,
            pincode: patient.pincode ?? null,
            guardianName: patient.guardianName,
            phone: patient.phone,
            alternatePhone: patient.alternatePhone ?? null,
            numberOfBoys: patient.numberOfBoys ?? null,
            numberOfGirls: patient.numberOfGirls ?? null,
            lmp: toSafeDate(patient.lmp),
            pregnancyWeeks: patient.pregnancyWeeks ?? null,
            pregnancyDays: patient.pregnancyDays ?? null,
          }).returning({ id: patientsSchema.id });
          finalPatientId = newPatient.id;
        } catch (pErr) {
          captureServiceError(pErr, "createCaseService", { step: "patientInsertDrizzle" });
          return { error: "Unable to create patient", status: 500 };
        }
      }

      if (!finalPatientId) {
        return { error: "Unable to determine patient for this case", status: 400 };
      }

      // ── Handle Pricing ─────────────────────────────────────────────────────
      let finalAmount = amount ?? null;
      if (finalAmount === null) {
        const orgSettings = await db.query.organizationSettings.findFirst();

        if (!orgSettings) {
          return { error: "Organization pricing settings not configured", status: 500 };
        }

        switch (serviceType) {
          case "X-Ray": finalAmount = orgSettings.xrayPrice ?? null; break;
          case "C.T.": finalAmount = orgSettings.ctPrice ?? null; break;
          case "M.R.I.": finalAmount = orgSettings.mriPrice ?? null; break;
          case "Sonography": finalAmount = orgSettings.sonographyPrice ?? null; break;
          case "Obs. Sonography": finalAmount = orgSettings.obsSonographyPrice ?? null; break;
          case "N.A.": finalAmount = orgSettings.defaultPrice ?? 0; break;
        }

        if (finalAmount === null) {
          return { error: "No default price configured for this service type.", status: 400 };
        }
      }

      // ── Create Case (with retry for case number collision) ─────────────────
      let newCaseResult: any = null;
      let lastError: any = null;

      for (let attempts = 0; attempts < 3; attempts++) {
        const caseNumber = await generateCaseNumber(supabase, profileData.organizationId);
        const insertData: any = {
          caseNumber,
          patientId: finalPatientId,
          serviceType,
          referredBy,
          attendingStaff: attendingStaff ?? null,
          amount: finalAmount,
          paymentMode,
        };

        if (caseDate) {
          insertData.createdAt = toSafeDate(caseDate);
        }

        try {
          const [inserted] = await db.insert(casesSchema).values(insertData).returning();
          newCaseResult = inserted;
          break;
        } catch (insErr: any) {
          lastError = insErr;
          if (insErr?.message?.includes("unique constraint") || insErr?.code === '23505') {
            continue;
          }
          break;
        }
      }

      if (!newCaseResult) {
        captureServiceError(lastError, "createCaseService", { step: "caseInsertDrizzle" });
        if (!patientId && patient && finalPatientId) {
          await db.delete(patientsSchema).where(eq(patientsSchema.id, finalPatientId));
        }
        return { error: lastError?.message ?? "Unable to create case", status: 500 };
      }

      // ── Finalize ───────────────────────────────────────────────────────────
      await db.insert(casePayments).values({
        caseId: newCaseResult.id,
        amount: finalAmount,
        mode: paymentMode,
      });

      await db.insert(activityLogs).values({
        userId: userId,
        action: "created_case",
        entityType: "case",
        entityId: newCaseResult.id,
        details: { patient_name: patient?.name || "Existing Patient" }
      });

      return { data: newCaseResult };
    }

    // ── Original Supabase Path (for tests) ───────────────────────────────────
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
        case "X-Ray": finalAmount = orgSettings?.xray_price ?? null; break;
        case "C.T.": finalAmount = orgSettings?.ct_price ?? null; break;
        case "M.R.I.": finalAmount = orgSettings?.mri_price ?? null; break;
        case "Sonography": finalAmount = orgSettings?.sonography_price ?? null; break;
        case "Obs. Sonography": finalAmount = orgSettings?.obs_sonography_price ?? null; break;
        case "N.A.": finalAmount = orgSettings?.default_price ?? 0; break;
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const updates: any = {};
      if (body.serviceType) updates.serviceType = body.serviceType;
      if (body.referredBy) updates.referredBy = body.referredBy;
      if (body.attendingStaff !== undefined) updates.attendingStaff = body.attendingStaff;
      if (body.amount !== undefined) updates.amount = body.amount;
      if (body.paymentMode) updates.paymentMode = body.paymentMode;

      if (Object.keys(updates).length === 0) {
        return { error: "No fields to update", status: 400 };
      }

      const [updatedCase] = await db
        .update(casesSchema)
        .set(updates)
        .where(and(
          eq(casesSchema.id, caseId),
          eq(casesSchema.isDeleted, false)
        ))
        .returning({
          id: casesSchema.id,
          case_number: casesSchema.caseNumber,
          service_type: casesSchema.serviceType,
          referred_by: casesSchema.referredBy,
          attending_staff: casesSchema.attendingStaff,
          amount: casesSchema.amount,
          payment_mode: casesSchema.paymentMode,
          created_at: casesSchema.createdAt
        });

      if (!updatedCase) {
        return { error: "Unable to update case", status: 500 };
      }

      await db.insert(activityLogs).values({
        userId: userId,
        action: "edited_case",
        entityType: "case",
        entityId: caseId,
        details: { updates: Object.keys(updates) }
      });

      return { data: updatedCase };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const sbUpdates: any = {};
    if (body.serviceType) sbUpdates.service_type = body.serviceType;
    if (body.referredBy) sbUpdates.referred_by = body.referredBy;
    if (body.attendingStaff !== undefined) sbUpdates.attending_staff = body.attendingStaff;
    if (body.amount !== undefined) sbUpdates.amount = body.amount;
    if (body.paymentMode) sbUpdates.payment_mode = body.paymentMode;

    if (Object.keys(sbUpdates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const { data, error } = await supabase
      .from("cases")
      .update(sbUpdates)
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
      details: { updates: Object.keys(sbUpdates) }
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const [deletedCase] = await db
        .update(casesSchema)
        .set({ isDeleted: true })
        .where(eq(casesSchema.id, caseId))
        .returning({ id: casesSchema.id, case_number: casesSchema.caseNumber });

      if (!deletedCase) {
        return { error: "Unable to delete case", status: 500 };
      }

      return { data: deletedCase };
    }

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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const { visitDate, notes, amount, paymentMode } = body;

      const existingCase = await db.query.cases.findFirst({
        where: eq(casesSchema.id, caseId),
        columns: { id: true }
      });

      if (!existingCase) {
        return { error: "Case not found", status: 404 };
      }

      const effectiveVisitDate = visitDate ? new Date(visitDate) : new Date();

      const [visit] = await db.insert(caseVisits).values({
        caseId,
        visitedAt: effectiveVisitDate,
        notes,
        amount: amount ?? null,
        paymentMode: paymentMode ?? null,
      }).returning({
        id: sql<string>`id`,
        case_id: sql<string>`case_id`,
        visited_at: sql<Date>`visited_at`,
        notes: sql<string | null>`notes`,
        amount: sql<number | null>`amount`,
        payment_mode: sql<string | null>`payment_mode`
      });

      if (!visit) {
        return { error: "Unable to log visit", status: 500 };
      }

      if (amount && paymentMode) {
        await db.insert(casePayments).values({
          caseId,
          amount,
          mode: paymentMode,
          paidAt: effectiveVisitDate,
        });
      }

      return { data: visit };
    }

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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true, role: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const existingCase = await db.query.cases.findFirst({
        where: eq(casesSchema.id, caseId),
        columns: { id: true }
      });

      if (!existingCase) {
        return { error: "Case not found", status: 404 };
      }

      const { type, content, description, imageUrl, reportType } = body;
      const finalDescription = reportType ? (description ? `${reportType}: ${description}` : reportType) : (description ?? null);
      const finalType = type || "other";

      const [report] = await db.insert(caseReports).values({
        caseId,
        type: finalType,
        content: content ?? null,
        description: finalDescription,
        imageUrl: imageUrl ?? null,
      }).returning({
        id: sql<string>`id`,
        case_id: sql<string>`case_id`,
        type: sql<string>`type`,
        content: sql<string | null>`content`,
        description: sql<string | null>`description`,
        image_url: sql<string | null>`image_url`,
        created_at: sql<Date>`created_at`
      });

      if (!report) {
        return { error: "Unable to add report", status: 500 };
      }

      await db.insert(activityLogs).values({
        organizationId: profileData.organizationId,
        userId: userId,
        action: "added_report",
        entityType: "case",
        entityId: caseId,
        details: { report_type: finalType, description: finalDescription }
      });

      return { data: report };
    }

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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      // Use IST (+05:30) for daily case queries
      const start = new Date(dateStr + "T00:00:00.000+05:30");
      const end = new Date(dateStr + "T23:59:59.999+05:30");

      const results = await db.query.cases.findMany({
        where: and(
          eq(casesSchema.isDeleted, false),
          gte(casesSchema.createdAt, start),
          lte(casesSchema.createdAt, end)
        ),
        with: {
          patient: {
            columns: {
              id: true, name: true, sex: true, ageYears: true, ageMonths: true, phone: true,
              addressLine1: true, city: true, guardianName: true
            }
          }
        },
        orderBy: [desc(casesSchema.createdAt)]
      });

      const mapped = results.map((c: any) => ({
        id: c.id,
        case_number: c.caseNumber,
        patient_id: c.patientId,
        service_type: c.serviceType,
        referred_by: c.referredBy,
        attending_staff: c.attendingStaff,
        amount: c.amount,
        payment_mode: c.paymentMode,
        created_at: c.createdAt,
        patient: c.patient ? {
          id: c.patient.id,
          name: c.patient.name,
          sex: c.patient.sex,
          age_years: c.patient.ageYears,
          age_months: c.patient.ageMonths,
          phone: c.patient.phone,
          address_line_1: c.patient.addressLine1,
          city: c.patient.city,
          guardian_name: c.patient.guardianName
        } : null
      }));

      return { data: mapped };
    }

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
    const end = dateStr + "T23:59:59.999+05:30";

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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true, role: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const caseDataResult = await db.query.cases.findFirst({
        where: eq(casesSchema.id, caseId),
        with: {
          patient: true
        }
      });

      if (!caseDataResult) {
        return { error: "Case not found", status: 404 };
      }

      const reports = await db.query.caseReports.findMany({
        where: eq(caseReports.caseId, caseId),
        orderBy: [desc(caseReports.createdAt)]
      });

      const visits = await db.query.caseVisits.findMany({
        where: eq(caseVisits.caseId, caseId),
        orderBy: [desc(caseVisits.visitedAt)]
      });

      const documents = await db.query.reportDocuments.findMany({
        where: eq(reportDocuments.caseId, caseId),
        orderBy: [desc(reportDocuments.createdAt)]
      });

      if (profileData.role === "doctor") {
        await db.insert(activityLogs).values({
          userId: userId,
          action: "viewed_case",
          entityType: "case",
          entityId: caseId,
          details: { patient_name: caseDataResult.patient?.name || "Unknown Patient" }
        });
      }

      const mappedCase = {
        id: caseDataResult.id,
        case_number: caseDataResult.caseNumber,
        organization_id: caseDataResult.organizationId,
        patient_id: caseDataResult.patientId,
        service_type: caseDataResult.serviceType,
        referred_by: caseDataResult.referredBy,
        attending_staff: caseDataResult.attendingStaff,
        amount: caseDataResult.amount,
        payment_mode: caseDataResult.paymentMode,
        is_deleted: caseDataResult.isDeleted,
        created_at: caseDataResult.createdAt,
        updated_at: caseDataResult.updatedAt,
        patient: caseDataResult.patient ? {
          id: caseDataResult.patient.id,
          name: caseDataResult.patient.name,
          sex: caseDataResult.patient.sex,
          date_of_birth: caseDataResult.patient.dateOfBirth,
          age_years: caseDataResult.patient.ageYears,
          age_months: caseDataResult.patient.ageMonths,
          address_line_1: caseDataResult.patient.addressLine1,
          address_line_2: caseDataResult.patient.addressLine2,
          area: caseDataResult.patient.area,
          city: caseDataResult.patient.city,
          pincode: caseDataResult.patient.pincode,
          guardian_name: caseDataResult.patient.guardianName,
          phone: caseDataResult.patient.phone,
          alternate_phone: caseDataResult.patient.alternatePhone,
          number_of_boys: caseDataResult.patient.numberOfBoys,
          number_of_girls: caseDataResult.patient.numberOfGirls,
          lmp: caseDataResult.patient.lmp,
          pregnancy_weeks: caseDataResult.patient.pregnancyWeeks,
          pregnancy_days: caseDataResult.patient.pregnancyDays
        } : null
      };

      return {
        data: {
          case: mappedCase,
          reports: reports.map((r: any) => ({
            id: r.id, description: r.description, image_url: r.imageUrl, created_at: r.createdAt, updated_at: r.updatedAt
          })),
          visits: visits.map((v: any) => ({
            id: v.id, visit_date: v.visitedAt, notes: v.notes, created_at: v.createdAt
          })),
          documents: documents.map((d: any) => ({
            id: d.id, case_id: d.caseId, file_url: d.fileUrl, file_name: d.fileName, file_type: d.contentType, notes: d.notes, created_at: d.createdAt
          }))
        }
      };
    }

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
        reports: reports ?? [],
        visits: visits ?? [],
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);
      const offset = (page - 1) * limit;

      const baseWhere = and(
        eq(casesSchema.isDeleted, false),
        q ? ilike(casesSchema.caseNumber, `%${q}%`) : undefined
      );

      const [{ count }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(casesSchema)
        .where(withOrgFilter(casesSchema, profileData.organizationId, baseWhere));

      const caseResults = await db.query.cases.findMany({
        where: and(
          eq(casesSchema.isDeleted, false),
          q ? ilike(casesSchema.caseNumber, `%${q}%`) : undefined
        ),
        with: {
          patient: {
            columns: {
              id: true, name: true, sex: true, ageYears: true, ageMonths: true, phone: true,
              addressLine1: true, city: true, guardianName: true
            }
          }
        },
        orderBy: [desc(casesSchema.createdAt)],
        limit: limit,
        offset: offset
      });

      const mappedCases = caseResults.map((c: any) => ({
        id: c.id,
        case_number: c.caseNumber,
        patient_id: c.patientId,
        service_type: c.serviceType,
        referred_by: c.referredBy,
        attending_staff: c.attendingStaff,
        amount: c.amount,
        payment_mode: c.paymentMode,
        created_at: c.createdAt,
        patient: c.patient ? {
          id: c.patient.id,
          name: c.patient.name,
          sex: c.patient.sex,
          age_years: c.patient.ageYears,
          age_months: c.patient.ageMonths,
          phone: c.patient.phone,
          address_line_1: c.patient.addressLine1,
          city: c.patient.city,
          guardian_name: c.patient.guardianName
        } : null
      }));

      return {
        data: {
          cases: mappedCases,
          total: count,
          page,
          limit,
          totalPages: Math.ceil(count / limit),
        }
      };
    }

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
            cases: simpleData ?? [],
            total: simpleCount ?? 0,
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
        cases: data ?? [],
        total: count ?? 0,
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const existingCase = await db.query.cases.findFirst({
        where: eq(casesSchema.id, caseId),
        columns: { id: true }
      });

      if (!existingCase) {
        return { error: "Case not found", status: 404 };
      }

      await db.delete(caseReports).where(and(
        eq(caseReports.id, reportId),
        eq(caseReports.caseId, caseId)
      ));

      await db.insert(activityLogs).values({
        userId: userId,
        action: "deleted_report",
        entityType: "case",
        entityId: caseId,
        details: { report_id: reportId }
      });

      return { data: null };
    }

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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const existingCase = await db.query.cases.findFirst({
        where: eq(casesSchema.id, caseId),
        columns: { id: true }
      });

      if (!existingCase) {
        return { error: "Case not found", status: 404 };
      }

      const { fileUrl, fileName, fileType, notes } = body;

      const [doc] = await db.insert(reportDocuments).values({
        caseId,
        fileUrl,
        fileName,
        contentType: fileType || "other",
        notes: notes || null
      }).returning({
        id: sql<string>`id`,
        case_id: sql<string>`case_id`,
        file_url: sql<string>`file_url`,
        file_name: sql<string>`file_name`,
        file_type: sql<string>`file_type`,
        notes: sql<string | null>`notes`,
        created_at: sql<Date>`created_at`
      });

      if (!doc) {
        return { error: "Failed to create document", status: 500 };
      }

      await db.insert(activityLogs).values({
        userId: userId,
        action: "added_document",
        entityType: "case",
        entityId: caseId,
        details: { file_name: fileName }
      });

      return { data: doc };
    }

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

    return { data: data };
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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const db = createOrgRepository(profileData.organizationId, baseDb);

      const existingCase = await db.query.cases.findFirst({
        where: eq(casesSchema.id, caseId)
      });

      if (!existingCase) {
        return { error: "Case not found", status: 404 };
      }

      await db.delete(reportDocuments).where(and(
        eq(reportDocuments.id, documentId),
        eq(reportDocuments.caseId, caseId)
      ));

      await db.insert(activityLogs).values({
        userId: userId,
        action: "deleted_document",
        entityType: "case",
        entityId: caseId,
        details: { document_id: documentId }
      });

      return { data: null };
    }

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