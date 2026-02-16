import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import { patientSearchQuerySchema } from "../schemas/case";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  const errors = error.flatten().fieldErrors;
  return c.json(
    {
      error: "Validation failed",
      details: errors,
    },
    400,
  );
}

export const patientSearchHandler = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = patientSearchQuerySchema.safeParse({
      q: query.q,
      phone: query.phone,
    });

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { q, phone } = parsed.data;
    const supabase = getSupabase(c.env);

    let request = supabase
      .from("patients")
      .select(
        "id, name, sex, date_of_birth, age_years, age_months, address, pincode, guardian_name, phone, number_of_boys, number_of_girls, lmp, last_intercourse_date",
      )
      .limit(50);

    if (phone) {
      request = request.ilike("phone", `%${phone}%`);
    }

    if (q) {
      // Simple name search; can be extended later.
      request = request.ilike("name", `%${q}%`);
    }

    const { data, error } = await request;

    if (error) {
      console.error("patientSearch: query error", error);
      return c.json(
        { error: error.message ?? "Unable to search patients" },
        500,
      );
    }

    return c.json({
      results: data ?? [],
    });
  } catch (err) {
    console.error("patientSearch handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const patientChronologyHandler = async (c: AppContext) => {
  try {
    const patientId = c.req.param("patientId");

    if (!patientId) {
      return c.json({ error: "patientId is required" }, 400);
    }

    const supabase = getSupabase(c.env);

    const { data: patient, error: patientError } = await supabase
      .from("patients")
      .select("id, name, sex, date_of_birth, age_years, age_months, address, pincode, guardian_name, phone, number_of_boys, number_of_girls, lmp, last_intercourse_date, created_at")
      .eq("id", patientId)
      .single();

    if (patientError || !patient) {
      console.error("patientChronology: patient error", patientError);
      return c.json(
        { error: patientError?.message ?? "Patient not found" },
        404,
      );
    }

    const { data: cases, error: casesError } = await supabase
      .from("cases")
      .select(
        `
        id,
        service_type,
        referred_by,
        attending_staff,
        amount,
        payment_mode,
        created_at,
        visits:case_visits (
          id,
          visited_at,
          notes
        ),
        reports:case_reports (
          id,
          type,
          content,
          image_url,
          created_at,
          documents:report_documents (
            id,
            file_url,
            file_name,
            file_size,
            content_type,
            uploaded_at
          )
        ),
        payments:case_payments (
          id,
          amount,
          mode,
          paid_at
        )
      `,
      )
      .eq("patient_id", patientId)
      .order("created_at", { ascending: true });

    if (casesError) {
      console.error("patientChronology: cases error", casesError);
      return c.json(
        { error: casesError.message ?? "Unable to fetch cases" },
        500,
      );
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

