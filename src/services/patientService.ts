import type { SupabaseClient } from "@supabase/supabase-js";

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
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "Organization not found", status: 403 };
  }

  const { q, phone, caseNumber } = params;

  // If searching by case number, search via the cases table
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
      return { error: error.message, status: 500 };
    }

    return { data: { results: caseResults ?? [], searchType: "caseNumber" } };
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
    return { error: error.message, status: 500 };
  }

  return { data: { results: data ?? [], searchType: q ? "name" : "phone" } };
};

export const patientChronologyService = async (
  supabase: SupabaseClient,
  userId: string,
  patientId: string,
): Promise<ServiceResult<any>> => {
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
    console.error("patientChronology: cases error", casesError);
    return { error: casesError.message ?? "Unable to fetch cases", status: 500 };
  }

  return { data: { patient, cases: cases ?? [] } };
};