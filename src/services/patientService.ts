import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { profiles, cases as casesSchema, patients as patientsSchema } from "../db/schema";
import { eq, and, ilike, or, desc } from "drizzle-orm";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const patientSearchService = async (
  supabase: SupabaseClient,
  userId: string,
  params: { q?: string; phone?: string; caseNumber?: string },
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const { q, phone, caseNumber } = params;

      if (caseNumber) {
        const caseResults = await db.query.cases.findMany({
          where: and(
            ilike(casesSchema.caseNumber, `%${caseNumber}%`),
            eq(casesSchema.organizationId, profileData.organizationId),
            eq(casesSchema.isDeleted, false)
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
          limit: 20
        });

        const mappedResults = caseResults.map((c: any) => ({
          id: c.id,
          case_number: c.caseNumber,
          service_type: c.serviceType,
          amount: c.amount,
          payment_mode: c.paymentMode,
          created_at: c.createdAt,
          is_deleted: c.isDeleted,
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

        return { data: { results: mappedResults, searchType: "caseNumber" } };
      }

      let whereClause: any = eq(patientsSchema.organizationId, profileData.organizationId);
      if (q) {
        whereClause = and(whereClause, ilike(patientsSchema.name, `%${q}%`));
      }
      if (phone) {
        whereClause = and(whereClause, or(
          ilike(patientsSchema.phone, `%${phone}%`),
          ilike(patientsSchema.alternatePhone, `%${phone}%`)
        ));
      }

      const patientsData = await db.query.patients.findMany({
        where: whereClause,
        columns: {
          id: true, name: true, sex: true, ageYears: true, ageMonths: true,
          phone: true, addressLine1: true, city: true, guardianName: true, createdAt: true
        },
        orderBy: [desc(patientsSchema.createdAt)],
        limit: 20
      });

      const mappedPatients = patientsData.map((p: any) => ({
        id: p.id,
        name: p.name,
        sex: p.sex,
        age_years: p.ageYears,
        age_months: p.ageMonths,
        phone: p.phone,
        address_line_1: p.addressLine1,
        city: p.city,
        guardian_name: p.guardianName,
        created_at: p.createdAt
      }));

      return { data: { results: mappedPatients, searchType: q ? "name" : "phone" } };
    }

    // ── Original Supabase Path (for tests) ───────────────────────────────────
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { q, phone, caseNumber } = params;

    if (caseNumber) {
      const { data: caseResults, error } = await supabase
        .from("cases")
        .select(`
          id,
          case_number,
          service_type,
          amount,
          payment_mode,
          created_at,
          is_deleted,
          patient:patients (
            id, name, sex, age_years, age_months, phone,
            address_line_1, city, guardian_name
          )
        `)
        .ilike("case_number", `%${caseNumber}%`)
        .eq("organization_id", profile.organization_id)
        .eq("is_deleted", false)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) {
        captureServiceError(error, "patientSearchService", { step: "caseNumberSearch" });
        return { error: error.message, status: 500 };
      }

      return { data: { results: caseResults ?? [], searchType: "caseNumber" } };
    }

    let query = supabase
      .from("patients")
      .select("id, name, sex, age_years, age_months, phone, address_line_1, city, guardian_name, created_at")
      .eq("organization_id", profile.organization_id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (q) {
      query = query.ilike("name", `%${q}%`);
    }

    if (phone) {
      query = query.or(`phone.ilike.%${phone}%,alternate_phone.ilike.%${phone}%`);
    }

    const { data, error } = await query;

    if (error) {
      captureServiceError(error, "patientSearchService", { step: "patientSearch" });
      return { error: error.message, status: 500 };
    }

    return { data: { results: data ?? [], searchType: q ? "name" : "phone" } };
  } catch (err) {
    captureServiceError(err, "patientSearchService");
    return { error: "An unexpected error occurred while searching patients", status: 500 };
  }
};

export const patientChronologyService = async (
  supabase: SupabaseClient,
  userId: string,
  patientId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);

      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const patientData = await db.query.patients.findFirst({
        where: and(
          eq(patientsSchema.id, patientId),
          eq(patientsSchema.organizationId, profileData.organizationId)
        )
      });

      if (!patientData) {
        return { error: "Patient not found", status: 404 };
      }

      const casesData = await db.query.cases.findMany({
        where: and(
          eq(casesSchema.patientId, patientId),
          eq(casesSchema.organizationId, profileData.organizationId),
          eq(casesSchema.isDeleted, false)
        ),
        with: {
          visits: {
            columns: { id: true, visitedAt: true, notes: true, amount: true, paymentMode: true, createdAt: true }
          },
          reports: {
            columns: { id: true, type: true, content: true, description: true, imageUrl: true, createdAt: true }
          },
          documents: {
            columns: { id: true, fileUrl: true, fileName: true, fileSize: true, contentType: true, uploadedAt: true }
          },
          payments: {
            columns: { id: true, amount: true, mode: true, paidAt: true, notes: true, createdAt: true }
          }
        },
        orderBy: [desc(casesSchema.createdAt)]
      });

      const mappedPatient = {
        id: patientData.id,
        name: patientData.name,
        sex: patientData.sex,
        date_of_birth: patientData.dateOfBirth,
        age_years: patientData.ageYears,
        age_months: patientData.ageMonths,
        address_line_1: patientData.addressLine1,
        address_line_2: patientData.addressLine2,
        address_line_3: patientData.addressLine3,
        area: patientData.area,
        city: patientData.city,
        pincode: patientData.pincode,
        guardian_name: patientData.guardianName,
        phone: patientData.phone,
        alternate_phone: patientData.alternatePhone,
        number_of_boys: patientData.numberOfBoys,
        number_of_girls: patientData.numberOfGirls,
        lmp: patientData.lmp,
        pregnancy_weeks: patientData.pregnancyWeeks,
        pregnancy_days: patientData.pregnancyDays,
        created_at: patientData.createdAt,
        updated_at: patientData.updatedAt,
      };

      const mappedCases = casesData.map((c: any) => ({
        id: c.id,
        case_number: c.caseNumber,
        service_type: c.serviceType,
        referred_by: c.referredBy,
        attending_staff: c.attendingStaff,
        amount: c.amount,
        payment_mode: c.paymentMode,
        created_at: c.createdAt,
        case_visits: c.visits.map((v: any) => ({
          id: v.id,
          visited_at: v.visitedAt,
          notes: v.notes,
          amount: v.amount,
          payment_mode: v.paymentMode,
          created_at: v.createdAt
        })),
        case_reports: c.reports ? c.reports.map((r: any) => ({
          id: r.id,
          type: r.type,
          content: r.content,
          description: r.description,
          image_url: r.imageUrl,
          created_at: r.createdAt,
          report_documents: []
        })) : [],
        report_documents: c.documents ? c.documents.map((d: any) => ({
          id: d.id,
          file_url: d.fileUrl,
          file_name: d.fileName,
          file_size: d.fileSize,
          content_type: d.contentType,
          uploaded_at: d.uploadedAt
        })) : [],
        case_payments: c.payments.map((p: any) => ({
          id: p.id,
          amount: p.amount,
          mode: p.mode,
          paid_at: p.paidAt,
          notes: p.notes,
          created_at: p.createdAt
        }))
      }));

      return { data: { patient: mappedPatient, cases: mappedCases } };
    }

    // ── Original Supabase Path (for tests) ───────────────────────────────────
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: patient, error: patientError } = await supabase
      .from("patients")
      .select(`
        id, name, sex, date_of_birth, age_years, age_months,
        address_line_1, address_line_2, address_line_3, area, city, pincode,
        guardian_name, phone, alternate_phone,
        number_of_boys, number_of_girls, lmp,
        pregnancy_weeks, pregnancy_days,
        created_at, updated_at
      `)
      .eq("id", patientId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (patientError || !patient) {
      return { error: "Patient not found", status: 404 };
    }

    const { data: cases, error: casesError } = await supabase
      .from("cases")
      .select(`
        id, case_number, service_type, referred_by, attending_staff,
        amount, payment_mode, created_at,
        case_visits (id, visited_at, notes, amount, payment_mode, created_at),
        case_reports (
          id, type, content, description, image_url, created_at,
          report_documents (id, file_url, file_name, file_size, content_type, uploaded_at)
        ),
        case_payments (id, amount, mode, paid_at, notes, created_at)
      `)
      .eq("patient_id", patientId)
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false)
      .order("created_at", { ascending: false });

    if (casesError) {
      captureServiceError(casesError, "patientChronologyService");
      return { error: casesError.message ?? "Unable to fetch cases", status: 500 };
    }

    return { data: { patient, cases: cases ?? [] } };
  } catch (err) {
    captureServiceError(err, "patientChronologyService");
    return { error: "An unexpected error occurred while fetching patient chronology", status: 500 };
  }
};