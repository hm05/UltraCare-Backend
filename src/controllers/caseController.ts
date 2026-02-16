import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import {
  createCaseSchema,
  logVisitSchema,
  createReportSchema,
  dailyCasesQuerySchema,
} from "../schemas/case";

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
    } = parsed.data;

    const supabase = getSupabase(c.env);

    const authedUser = c.get("user");

    // Look up the current user's organization so we can scope
    // patients/cases and pull default pricing.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", authedUser.id)
      .single();

    if (profileError || !profile?.organization_id) {
      console.error("createCase: profile/org lookup error", profileError);
      return c.json(
        { error: profileError?.message ?? "Unable to resolve organization" },
        500,
      );
    }

    let finalPatientId = patientId ?? null;

    // If patientId not provided, create a new patient record first.
    if (!finalPatientId && patient) {
      const { data: newPatient, error: patientError } = await supabase
        .from("patients")
        .insert({
          organization_id: profile.organization_id,
          name: patient.name,
          sex: patient.sex,
          date_of_birth: patient.dateOfBirth ?? null,
          age: patient.ageYears ?? null,
          age_years: patient.ageYears ?? null,
          age_months: patient.ageMonths ?? null,
          address: patient.address,
          pincode: patient.pincode ?? null,
          guardian_name: patient.guardianName,
          phone: patient.phone,
          number_of_boys: patient.numberOfBoys ?? null,
          number_of_girls: patient.numberOfGirls ?? null,
          lmp: patient.lmp ?? null,
          last_intercourse_date: patient.lastIntercourseDate ?? null,
        })
        .select("id, name, sex, age_years, age_months, address, guardian_name, phone")
        .single();

      if (patientError || !newPatient) {
        console.error("createCase: patient insert error", patientError);
        return c.json(
          { error: patientError?.message ?? "Unable to create patient" },
          500,
        );
      }

      finalPatientId = newPatient.id;
    }

    if (!finalPatientId) {
      // Should not happen because of Zod refine, but just in case.
      return c.json(
        { error: "Unable to determine patient for this case" },
        400,
      );
    }

    // Determine final amount:
    // - if explicit amount is provided, use it
    // - otherwise, fall back to organization default pricing for the service type
    let finalAmount = amount ?? null;

    if (finalAmount === null) {
      const { data: orgSettings, error: orgError } = await supabase
        .from("organization_settings")
        .select(
          "xray_price, ct_price, mri_price, sonography_price, obs_sonography_price, default_price",
        )
        .eq("organization_id", profile.organization_id)
        .single();

      if (orgError) {
        console.error("createCase: organization settings error", orgError);
        return c.json(
          {
            error:
              orgError.message ??
              "Organization pricing settings not configured",
          },
          500,
        );
      }

      switch (serviceType) {
        case "X-Ray":
          finalAmount = orgSettings?.xray_price ?? null;
          break;
        case "C.T.":
          finalAmount = orgSettings?.ct_price ?? null;
          break;
        case "M.R.I.":
          finalAmount = orgSettings?.mri_price ?? null;
          break;
        case "Sonography":
          finalAmount = orgSettings?.sonography_price ?? null;
          break;
        case "Obs. Sonography":
          finalAmount = orgSettings?.obs_sonography_price ?? null;
          break;
        case "N.A.":
          finalAmount = orgSettings?.default_price ?? 0;
          break;
      }

      if (finalAmount === null) {
        return c.json(
          {
            error:
              "No default price configured for this service type. Please ask admin to set organization pricing.",
          },
          400,
        );
      }
    }

    const { data: newCase, error: caseError } = await supabase
      .from("cases")
      .insert({
        organization_id: profile.organization_id,
        patient_id: finalPatientId,
        service_type: serviceType,
        referred_by: referredBy,
        attending_staff: attendingStaff ?? null,
        amount: finalAmount,
        payment_mode: paymentMode,
        // created_at is assumed to be default NOW() in DB.
      })
      .select(
        "id, patient_id, service_type, referred_by, attending_staff, amount, payment_mode, created_at",
      )
      .single();

    if (caseError || !newCase) {
      console.error("createCase: case insert error", caseError);
      return c.json(
        { error: caseError?.message ?? "Unable to create case" },
        500,
      );
    }

    return c.json(
      {
        message: "Case created successfully",
        case: newCase,
      },
      201,
    );
  } catch (err) {
    console.error("createCase handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const logVisitHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");

    if (!caseId) {
      return c.json({ error: "caseId is required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = logVisitSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { visitDate, notes } = parsed.data;
    const supabase = getSupabase(c.env);

    const effectiveVisitDate =
      visitDate ?? new Date().toISOString();

    const { data, error } = await supabase
      .from("case_visits")
      .insert({
        case_id: caseId,
        visited_at: effectiveVisitDate,
        notes,
      })
      .select("id, case_id, visited_at, notes")
      .single();

    if (error || !data) {
      console.error("logVisit: insert error", error);
      return c.json(
        { error: error?.message ?? "Unable to log visit" },
        500,
      );
    }

    return c.json(
      {
        message: "Visit logged successfully",
        visit: data,
      },
      201,
    );
  } catch (err) {
    console.error("logVisit handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createReportHandler = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");

    if (!caseId) {
      return c.json({ error: "caseId is required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = createReportSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { type, content } = parsed.data;
    const supabase = getSupabase(c.env);

    const { data, error } = await supabase
      .from("case_reports")
      .insert({
        case_id: caseId,
        type,
        content,
      })
      .select("id, case_id, type, content, created_at")
      .single();

    if (error || !data) {
      console.error("createReport: insert error", error);
      return c.json(
        { error: error?.message ?? "Unable to add report" },
        500,
      );
    }

    return c.json(
      {
        message: "Report added successfully",
        report: data,
      },
      201,
    );
  } catch (err) {
    console.error("createReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const doctorDailyCasesHandler = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const parsed = dailyCasesQuerySchema.safeParse({
      date: query.date,
    });

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const today = new Date();
    const dateStr =
      parsed.data.date ??
      today.toISOString().slice(0, 10); // YYYY-MM-DD

    const start = new Date(dateStr + "T00:00:00.000Z").toISOString();
    const end = new Date(dateStr + "T23:59:59.999Z").toISOString();

    const supabase = getSupabase(c.env);

    const { data, error } = await supabase
      .from("cases")
      .select(
        `
        id,
        patient_id,
        service_type,
        referred_by,
        attending_staff,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id,
          name,
          sex,
          age_years,
          age_months,
          address,
          guardian_name,
          phone
        )
      `,
      )
      .gte("created_at", start)
      .lte("created_at", end)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("doctorDailyCases: query error", error);
      return c.json(
        { error: error.message ?? "Unable to fetch daily cases" },
        500,
      );
    }

    return c.json({
      date: dateStr,
      cases: data ?? [],
    });
  } catch (err) {
    console.error("doctorDailyCases handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

