import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import { organizationPricingSchema } from "../schemas/organization";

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

async function getOrganizationId(c: AppContext, supabase = getSupabase(c.env)) {
  const user = c.get("user");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", user.id)
    .single();

  if (error || !profile?.organization_id) {
    console.error("organizationController: profile/org lookup error", error);
    return {
      organizationId: null as string | null,
      errorResponse: c.json(
        { error: error?.message ?? "Unable to resolve organization" },
        500,
      ),
    };
  }

  return { organizationId: profile.organization_id as string, errorResponse: null };
}

export const getOrganizationPricingHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabase(c.env);
    const { organizationId, errorResponse } = await getOrganizationId(c, supabase);

    if (errorResponse) {
      return errorResponse;
    }

    const { data, error } = await supabase
      .from("organization_settings")
      .select("xray_price, ct_price, mri_price, sonography_price, obs_sonography_price, default_price")
      .eq("organization_id", organizationId)
      .single();

    if (error) {
      // If no row yet, just return nulls so UI can prompt admin to set them.
      if (error.code === "PGRST116") {
        return c.json({
          xrayPrice: null,
          ctPrice: null,
          mriPrice: null,
          sonographyPrice: null,
          obsSonographyPrice: null,
          defaultPrice: null,
        });
      }

      console.error("getOrganizationPricing: query error", error);
      return c.json(
        { error: error.message ?? "Unable to fetch organization pricing" },
        500,
      );
    }

    return c.json({
      xrayPrice: data?.xray_price ?? null,
      ctPrice: data?.ct_price ?? null,
      mriPrice: data?.mri_price ?? null,
      sonographyPrice: data?.sonography_price ?? null,
      obsSonographyPrice: data?.obs_sonography_price ?? null,
      defaultPrice: data?.default_price ?? null,
    });
  } catch (err) {
    console.error("getOrganizationPricing handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const upsertOrganizationPricingHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabase(c.env);
    const { organizationId, errorResponse } = await getOrganizationId(c, supabase);

    if (errorResponse) {
      return errorResponse;
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationPricingSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { xrayPrice, ctPrice, mriPrice, sonographyPrice, obsSonographyPrice, defaultPrice } = parsed.data;

    // Upsert pricing row for this organization.
    const { data, error } = await supabase
      .from("organization_settings")
      .upsert(
        {
          organization_id: organizationId,
          xray_price: xrayPrice,
          ct_price: ctPrice,
          mri_price: mriPrice,
          sonography_price: sonographyPrice,
          obs_sonography_price: obsSonographyPrice,
          default_price: defaultPrice ?? 0,
        },
        { onConflict: "organization_id" },
      )
      .select("organization_id, xray_price, ct_price, mri_price, sonography_price, obs_sonography_price, default_price")
      .single();

    if (error || !data) {
      console.error("upsertOrganizationPricing: upsert error", error);
      return c.json(
        { error: error?.message ?? "Unable to save organization pricing" },
        500,
      );
    }

    return c.json(
      {
        message: "Organization pricing updated successfully",
        pricing: {
          xrayPrice: data.xray_price,
          ctPrice: data.ct_price,
          mriPrice: data.mri_price,
          sonographyPrice: data.sonography_price,
          obsSonographyPrice: data.obs_sonography_price,
          defaultPrice: data.default_price,
        },
      },
      200,
    );
  } catch (err) {
    console.error("upsertOrganizationPricing handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Get organization dashboard with financial aggregation.
 * Supports ?period=daily|monthly|yearly&date=YYYY-MM-DD
 */
export const getOrgDashboardHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabase(c.env);
    const { organizationId, errorResponse } = await getOrganizationId(c, supabase);

    if (errorResponse) {
      return errorResponse;
    }

    // Parse period and date
    const period = (c.req.query("period") as string) || "daily";
    const dateStr = c.req.query("date") || new Date().toISOString().slice(0, 10);

    let startDate: string;
    let endDate: string;

    switch (period) {
      case "yearly": {
        const year = new Date(dateStr).getFullYear();
        startDate = `${year}-01-01T00:00:00.000Z`;
        endDate = `${year}-12-31T23:59:59.999Z`;
        break;
      }
      case "monthly": {
        const d = new Date(dateStr);
        const year2 = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const lastDay = new Date(year2, d.getMonth() + 1, 0).getDate();
        startDate = `${year2}-${month}-01T00:00:00.000Z`;
        endDate = `${year2}-${month}-${String(lastDay).padStart(2, "0")}T23:59:59.999Z`;
        break;
      }
      default: {
        // daily
        startDate = `${dateStr}T00:00:00.000Z`;
        endDate = `${dateStr}T23:59:59.999Z`;
        break;
      }
    }

    // 1. Collection (sum of case amounts)
    const { data: cases } = await supabase
      .from("cases")
      .select("amount, service_type, payment_mode")
      .eq("organization_id", organizationId)
      .gte("created_at", startDate)
      .lte("created_at", endDate);

    const totalCollection = (cases || []).reduce(
      (sum, c) => sum + (c.amount || 0),
      0,
    );

    // 2. Patient count
    const { count: patientCount } = await supabase
      .from("patients")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId);

    // 3. Staff expense (sum of staff salaries — monthly salary)
    const { data: staffProfiles } = await supabase
      .from("profiles")
      .select("salary")
      .eq("organization_id", organizationId)
      .eq("role", "staff");

    const totalStaffExpense = (staffProfiles || []).reduce(
      (sum, p) => sum + (p.salary || 0),
      0,
    );

    // 4. Referral expense (sum of referral amounts for cases in the period)
    const { data: referralDoctors } = await supabase
      .from("referral_doctors")
      .select("doctor_name, referral_percentage")
      .eq("organization_id", organizationId);

    let totalReferralExpense = 0;

    if (referralDoctors && referralDoctors.length > 0) {
      for (const doc of referralDoctors) {
        const { data: refCases } = await supabase
          .from("cases")
          .select("amount")
          .eq("organization_id", organizationId)
          .eq("referred_by", doc.doctor_name)
          .gte("created_at", startDate)
          .lte("created_at", endDate);

        const refTotal = (refCases || []).reduce(
          (sum, c) => sum + (c.amount || 0),
          0,
        );
        totalReferralExpense += (refTotal * doc.referral_percentage) / 100;
      }
    }

    // Service breakdown
    const serviceBreakdown: Record<string, { count: number; amount: number }> = {};
    (cases || []).forEach((caseItem) => {
      const st = caseItem.service_type;
      if (!serviceBreakdown[st]) {
        serviceBreakdown[st] = { count: 0, amount: 0 };
      }
      serviceBreakdown[st].count += 1;
      serviceBreakdown[st].amount += caseItem.amount || 0;
    });

    return c.json({
      period,
      dateRange: { startDate, endDate },
      totalCollection,
      totalCases: cases?.length || 0,
      patientCount: patientCount || 0,
      staffExpense: totalStaffExpense,
      referralExpense: Math.round(totalReferralExpense * 100) / 100,
      netCollection:
        Math.round(
          (totalCollection - totalStaffExpense - totalReferralExpense) * 100,
        ) / 100,
      serviceBreakdown: Object.entries(serviceBreakdown).map(
        ([serviceType, data]) => ({
          serviceType,
          count: data.count,
          amount: data.amount,
        }),
      ),
    });
  } catch (err) {
    console.error("getOrgDashboard handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
