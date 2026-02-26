import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import { patientSearchQuerySchema } from "../schemas/case";

type AppContext = Context<AppBindings>;

/**
 * Search patients by name, phone, or case number.
 * Accessible by both doctor and staff.
 */
export const patientSearchHandler = async (c: AppContext) => {
  try {
    const raw = c.req.query();
    const parsed = patientSearchQuerySchema.safeParse({
      q: raw.q || undefined,
      phone: raw.phone || undefined,
      caseNumber: raw.caseNumber || undefined,
    });

    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const { getSupabaseAdmin } = await import("../db");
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

    const { q, phone, caseNumber } = parsed.data;

    // If searching by case number, search via cases table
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
        console.error("patientSearch (caseNumber):", error);
        return c.json({ error: error.message }, 500);
      }

      return c.json({ results: caseResults ?? [], searchType: "caseNumber" });
    }

    // Search patients by name or phone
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
      console.error("patientSearch:", error);
      return c.json({ error: error.message }, 500);
    }

    return c.json({ results: data ?? [], searchType: q ? "name" : "phone" });
  } catch (err) {
    console.error("patientSearch handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Get complete patient chronology: cases, visits, reports, payments.
 * Accessible by doctor only (enforced via route middleware).
 */
export const patientChronologyHandler = async (c: AppContext) => {
  try {
    const patientId = c.req.param("patientId");
    if (!patientId) return c.json({ error: "patientId is required" }, 400);

    const { getSupabaseAdmin } = await import("../db");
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

    // Fetch patient with all related data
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
      return c.json({ error: "Patient not found" }, 404);
    }

    // Fetch all cases for this patient (non-deleted)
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
      console.error("patientChronology: cases error", casesError);
      return c.json({ error: casesError.message ?? "Unable to fetch cases" }, 500);
    }

    return c.json({
      patient,
      cases: cases ?? [],
    });
  } catch (err) {
    console.error("patientChronology handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
