import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import { organizationPricingSchema, createStaffSchema, organizationSetupSchema } from "../schemas/organization";
import { DEFAULT_REPORT_TEMPLATES } from "../services/organizationService";

type AppContext = Context<AppBindings>;

/**
 * Organization Setup — called after registration + email verification.
 * Creates the organization, links it to the doctor profile, sets pricing, and seeds default report templates.
 */
export const organizationSetupHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = organizationSetupSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const {
      organizationName,
      organizationAddress,
      organizationPhone,
      organizationEmail,
      registrationNumber,
      website,
      logoUrl,
      pricing,
    } = parseResult.data;

    const adminSupabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    // Check if user already has an organization
    const { data: existingProfile } = await adminSupabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (existingProfile?.organization_id) {
      return c.json({ error: "Organization already set up" }, 409);
    }

    // 1. Create the organization
    const { data: orgData, error: orgError } = await adminSupabase
      .from("organizations")
      .insert({
        name: organizationName,
        address: organizationAddress ?? null,
        phone: organizationPhone ?? null,
        email: organizationEmail ?? null,
        logo_url: logoUrl ?? null,
        registration_number: registrationNumber ?? null,
        website: website ?? null,
      })
      .select("id")
      .single();

    if (orgError || !orgData) {
      console.error("Organization insert error:", orgError);
      return c.json({ error: orgError?.message ?? "Organization setup failed" }, 500);
    }

    // 2. Link organization to the doctor profile
    const { error: linkError } = await adminSupabase
      .from("profiles")
      .update({ organization_id: orgData.id })
      .eq("id", user.id);

    if (linkError) {
      console.error("Profile org link error:", linkError);
      await adminSupabase.from("organizations").delete().eq("id", orgData.id);
      return c.json({ error: linkError.message ?? "Failed to link organization" }, 500);
    }

    // 3. Optionally create organization pricing settings
    let savedPricing = null;
    if (pricing) {
      const { data: pricingData, error: pricingError } = await adminSupabase
        .from("organization_settings")
        .insert({
          organization_id: orgData.id,
          xray_price: pricing.xrayPrice ?? null,
          ct_price: pricing.ctPrice ?? null,
          mri_price: pricing.mriPrice ?? null,
          sonography_price: pricing.sonographyPrice ?? null,
          obs_sonography_price: pricing.obsSonographyPrice ?? null,
          default_price: pricing.defaultPrice ?? null,
        })
        .select("xray_price, ct_price, mri_price, sonography_price, obs_sonography_price, default_price")
        .single();

      if (!pricingError && pricingData) {
        savedPricing = pricingData;
      }
    }

    // 4. Seed default report templates for this organization
    const templateInserts = Object.entries(DEFAULT_REPORT_TEMPLATES).map(
      ([reportType, templateContent]) => ({
        organization_id: orgData.id,
        report_type: reportType,
        template_content: templateContent,
      }),
    );

    await adminSupabase.from("report_templates").insert(templateInserts);

    return c.json(
      {
        message: "Organization setup complete",
        organizationId: orgData.id,
        ...(savedPricing ? { pricing: savedPricing } : {}),
      },
      201,
    );
  } catch (err) {
    console.error("Organization setup handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getOrganizationInfoHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const { data: org, error } = await supabase
      .from("organizations")
      .select("id, name, address, phone, email, logo_url, registration_number, website, created_at")
      .eq("id", profile.organization_id)
      .single();

    if (error || !org) {
      return c.json({ error: error?.message ?? "Organization not found" }, 404);
    }

    return c.json({ organization: org });
  } catch (err) {
    console.error("getOrganizationInfo error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateOrganizationInfoHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const updates: any = {};
    if (json.name) updates.name = json.name;
    if (json.address !== undefined) updates.address = json.address;
    if (json.phone !== undefined) updates.phone = json.phone;
    if (json.email !== undefined) updates.email = json.email;
    if (json.logoUrl !== undefined) updates.logo_url = json.logoUrl;
    if (json.registrationNumber !== undefined) updates.registration_number = json.registrationNumber;
    if (json.website !== undefined) updates.website = json.website;
    if (json.formFImageUrl !== undefined) updates.form_f_image_url = json.formFImageUrl || null;
    if (json.formFConfig !== undefined) updates.form_f_config = json.formFConfig;

    if (Object.keys(updates).length === 0) {
      return c.json({ error: "No fields to update" }, 400);
    }

    const { data, error } = await supabase
      .from("organizations")
      .update(updates)
      .eq("id", profile.organization_id)
      .select("id, name, address, phone, email, logo_url, registration_number, website, form_f_image_url, form_f_config")
      .single();

    if (error || !data) {
      return c.json({ error: error?.message ?? "Unable to update organization" }, 500);
    }

    return c.json({ message: "Organization updated", organization: data });
  } catch (err) {
    console.error("updateOrganizationInfo error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getPricingHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const { data, error } = await supabase
      .from("organization_settings")
      .select("sonography_price, obs_sonography_price, ct_price, mri_price, xray_price, default_price")
      .eq("organization_id", profile.organization_id)
      .single();

    if (error) {
      return c.json({ error: error.message }, 500);
    }

    return c.json({ pricing: data ?? {} });
  } catch (err) {
    console.error("getPricing error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updatePricingHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationPricingSchema.safeParse(json);

    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const { data, error } = await supabase
      .from("organization_settings")
      .upsert(
        {
          organization_id: profile.organization_id,
          sonography_price: parsed.data.sonographyPrice,
          obs_sonography_price: parsed.data.obsSonographyPrice,
          ct_price: parsed.data.ctPrice,
          mri_price: parsed.data.mriPrice,
          xray_price: parsed.data.xrayPrice,
          default_price: parsed.data.defaultPrice ?? null,
        },
        { onConflict: "organization_id" },
      )
      .select("sonography_price, obs_sonography_price, ct_price, mri_price, xray_price, default_price")
      .single();

    if (error) {
      return c.json({ error: error.message }, 500);
    }

    return c.json({ message: "Pricing updated", pricing: data });
  } catch (err) {
    console.error("updatePricing error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getOrganizationDashboardHandler = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const period = query.period ?? "daily"; // daily | monthly | yearly
    const dateStr = query.date ?? new Date().toLocaleDateString("en-CA");

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    let start: string, end: string;
    const d = new Date(dateStr);

    switch (period) {
      case "yearly": {
        const year = d.getFullYear();
        start = `${year}-01-01T00:00:00.000+05:30`;
        end = `${year}-12-31T23:59:59.999+05:30`;
        break;
      }
      case "monthly": {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        start = `${year}-${month}-01T00:00:00.000+05:30`;
        const lastDay = new Date(year, d.getMonth() + 1, 0).getDate();
        end = `${year}-${month}-${lastDay}T23:59:59.999+05:30`;
        break;
      }
      default: { // daily
        start = `${dateStr}T00:00:00.000+05:30`;
        end = `${dateStr}T23:59:59.999+05:30`;
      }
    }

    // Financial Year Logic (April 1 to March 31)
    const currentMonth = d.getMonth(); // 0 is Jan, 3 is Apr
    const fyStartYear = currentMonth >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    const fyStart = `${fyStartYear}-04-01T00:00:00.000+05:30`;
    const fyEnd = `${fyStartYear + 1}-03-31T23:59:59.999+05:30`;

    // Get all non-deleted cases in the selected period
    const { data: periodCases, error: periodCasesError } = await supabase
      .from("cases")
      .select("id, service_type, amount, payment_mode, referred_by, created_at")
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false)
      .gte("created_at", start)
      .lte("created_at", end);

    if (periodCasesError) {
      return c.json({ error: periodCasesError.message }, 500);
    }

    // Get all non-deleted cases in the Financial Year
    const { data: fyCases, error: fyCasesError } = await supabase
      .from("cases")
      .select("id, amount, referred_by, created_at")
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false)
      .gte("created_at", fyStart)
      .lte("created_at", fyEnd);

    if (fyCasesError) {
      return c.json({ error: fyCasesError.message }, 500);
    }

    const allPeriodCases = periodCases ?? [];
    const allFyCases = fyCases ?? [];

    // Total collection (Financial Year)
    const totalCollection = allFyCases.reduce((sum, c) => sum + Number(c.amount ?? 0), 0);

    // Patient count (total for the org)
    const { count: patientCount } = await supabase
      .from("patients")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", profile.organization_id);

    // Staff expense
    const { data: staffProfiles } = await supabase
      .from("profiles")
      .select("salary")
      .eq("organization_id", profile.organization_id)
      .eq("role", "staff");

    const staffExpense = (staffProfiles ?? []).reduce(
      (sum, s) => sum + Number(s.salary ?? 0),
      0,
    );

    // Referral expense (Financial Year)
    const { data: refDoctors } = await supabase
      .from("referral_doctors")
      .select("doctor_name, referral_percentage")
      .eq("organization_id", profile.organization_id);

    let referralExpense = 0;
    for (const doc of refDoctors ?? []) {
      const docCases = allFyCases.filter(
        (c) => c.referred_by?.toLowerCase() === doc.doctor_name?.toLowerCase(),
      );
      const docTotal = docCases.reduce((sum, c) => sum + Number(c.amount ?? 0), 0);
      referralExpense += (docTotal * Number(doc.referral_percentage ?? 0)) / 100;
    }

    const netCollection = totalCollection - staffExpense - referralExpense;

    // Service breakdown (Selected Period)
    const serviceBreakdown: Record<string, { count: number; amount: number }> = {};
    for (const caseItem of allPeriodCases) {
      const st = caseItem.service_type;
      if (!serviceBreakdown[st]) {
        serviceBreakdown[st] = { count: 0, amount: 0 };
      }
      serviceBreakdown[st].count++;
      serviceBreakdown[st].amount += Number(caseItem.amount ?? 0);
    }

    // Weekly Trend (Past 7 days)
    const weeklyStart = new Date(d);
    weeklyStart.setDate(d.getDate() - 6);
    const weeklyStartStr = `${weeklyStart.toLocaleDateString("en-CA")}T00:00:00.000+05:30`;

    const { data: weeklyCases } = await supabase
      .from("cases")
      .select("id, created_at")
      .eq("organization_id", profile.organization_id)
      .eq("is_deleted", false)
      .gte("created_at", weeklyStartStr)
      .lte("created_at", `${dateStr}T23:59:59.999+05:30`);

    const weeklyTrendMap: Record<string, number> = {};
    for (const c of (weeklyCases ?? [])) {
      const date = new Date(c.created_at);
      const istTime = date.getTime() + (5.5 * 60 * 60 * 1000);
      const istDateStr = new Date(istTime).toISOString().slice(0, 10);
      weeklyTrendMap[istDateStr] = (weeklyTrendMap[istDateStr] || 0) + 1;
    }
    const weeklyTrend = Object.entries(weeklyTrendMap).map(([date, count]) => ({ date, count }));

    return c.json({
      period,
      date: dateStr,
      totalCollection,
      patientCount: patientCount ?? 0,
      staffExpense,
      referralExpense: Math.round(referralExpense * 100) / 100,
      netCollection: Math.round(netCollection * 100) / 100,
      caseCount: allPeriodCases.length,
      serviceBreakdown,
      weeklyTrend,
    });
  } catch (err) {
    console.error("getOrganizationDashboard error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

// ============================================
// Report Templates CRUD
// ============================================
export const getReportTemplatesHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const { data, error } = await supabase
      .from("report_templates")
      .select("id, report_type, template_content, updated_at")
      .eq("organization_id", profile.organization_id)
      .order("report_type");

    if (error) {
      return c.json({ error: error.message }, 500);
    }

    return c.json({ templates: data ?? [] });
  } catch (err) {
    console.error("getReportTemplates error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const upsertReportTemplateHandler = async (c: AppContext) => {
  try {
    const reportType = c.req.param("reportType");
    if (!reportType) return c.json({ error: "reportType is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    if (!json.templateContent) {
      return c.json({ error: "templateContent is required" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const { data, error } = await supabase
      .from("report_templates")
      .upsert(
        {
          organization_id: profile.organization_id,
          report_type: reportType,
          template_content: json.templateContent,
        },
        { onConflict: "organization_id,report_type" },
      )
      .select("id, report_type, template_content, updated_at")
      .single();

    if (error) {
      return c.json({ error: error.message }, 500);
    }

    return c.json({ message: "Template saved", template: data });
  } catch (err) {
    console.error("upsertReportTemplate error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

// ============================================
// Staff Management
// ============================================
export const listStaffHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "No organization linked" }, 404);
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, first_name, last_name, phone, salary, role, change_password_on_login, created_at")
      .eq("organization_id", profile.organization_id)
      .eq("role", "staff")
      .order("created_at", { ascending: false });

    if (error) {
      return c.json({ error: error.message }, 500);
    }

    return c.json({ staff: data ?? [] });
  } catch (err) {
    console.error("listStaff error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createStaffHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = createStaffSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const { username, password, firstName, lastName, phone, salary, changePasswordOnLogin } =
      parseResult.data;

    const adminSupabase = getSupabaseAdmin(c.env);
    const callerUser = c.get("user");

    // Look up caller's profile to get their organization and verify role
    const { data: callerProfile, error: profileError } = await adminSupabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", callerUser.id)
      .single();

    if (profileError || !callerProfile) {
      return c.json({ error: "Unable to resolve your profile" }, 500);
    }

    if (callerProfile.role !== "doctor" && callerProfile.role !== "admin") {
      return c.json({ error: "Forbidden — only doctors/admins can create staff" }, 403);
    }

    if (!callerProfile.organization_id) {
      return c.json({ error: "You must belong to an organization before creating staff" }, 400);
    }

    // Check if username already exists in this organization
    const { data: existing } = await adminSupabase
      .from("profiles")
      .select("id")
      .eq("organization_id", callerProfile.organization_id)
      .eq("username", username)
      .maybeSingle();

    if (existing) {
      return c.json({ error: "Username already taken in this organization" }, 409);
    }

    // Organization-specific pseudo-email so the same username in different orgs gets a unique auth identity
    const orgSuffix = String(callerProfile.organization_id).replace(/-/g, "");
    const pseudoEmail = `${username}.${orgSuffix}@staff.ultracare.internal`;

    // Create auth user
    const { data: authData, error: authError } =
      await adminSupabase.auth.admin.createUser({
        email: pseudoEmail,
        password,
        email_confirm: true,
      });

    if (authError || !authData.user) {
      console.error("createStaff: auth error:", authError);
      return c.json({ error: authError?.message ?? "Unable to create staff user" }, 400);
    }

    // Insert profile row
    const { data: staffProfile, error: insertError } = await adminSupabase
      .from("profiles")
      .insert({
        id: authData.user.id,
        email: pseudoEmail,
        username,
        first_name: firstName,
        last_name: lastName,
        phone: phone ?? null,
        salary: salary ?? null,
        role: "staff",
        organization_id: callerProfile.organization_id,
        change_password_on_login: changePasswordOnLogin ?? false,
      })
      .select("id, username, first_name, last_name, phone, salary, role, organization_id, change_password_on_login")
      .single();

    if (insertError) {
      console.error("createStaff: profile insert error:", insertError);
      await adminSupabase.auth.admin.deleteUser(authData.user.id);
      return c.json({ error: insertError.message ?? "Profile setup failed" }, 500);
    }

    return c.json(
      {
        message: "Staff user created successfully",
        user: { id: authData.user.id, username },
        profile: staffProfile,
      },
      201,
    );
  } catch (err) {
    console.error("createStaff handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteStaffHandler = async (c: AppContext) => {
  try {
    const staffId = c.req.param("staffId");
    if (!staffId) return c.json({ error: "staffId is required" }, 400);

    const adminSupabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    // Verify caller and target are in the same org
    const { data: callerProfile } = await adminSupabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    const { data: targetProfile } = await adminSupabase
      .from("profiles")
      .select("organization_id, role")
      .eq("id", staffId)
      .single();

    if (!callerProfile?.organization_id || !targetProfile) {
      return c.json({ error: "Staff member not found" }, 404);
    }

    if (callerProfile.organization_id !== targetProfile.organization_id) {
      return c.json({ error: "Forbidden" }, 403);
    }

    if (targetProfile.role !== "staff") {
      return c.json({ error: "Can only delete staff accounts" }, 400);
    }

    // Delete the auth user (cascade deletes the profile)
    const { error } = await adminSupabase.auth.admin.deleteUser(staffId);

    if (error) {
      console.error("deleteStaff: auth error", error);
      return c.json({ error: error.message ?? "Unable to delete staff" }, 500);
    }

    return c.json({ message: "Staff member deleted successfully" });
  } catch (err) {
    console.error("deleteStaff error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
