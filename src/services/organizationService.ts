import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { 
  profiles, 
  organizations, 
  organizationSettings, 
  reportTemplates, 
  activityLogs,
  cases as casesSchema,
  patients as patientsSchema,
  referralDoctors as referralDoctorsSchema
} from "../db/schema";
import { eq, and, sql, gte, lte } from "drizzle-orm";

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

export const organizationSetupService = async (
  adminSupabase: SupabaseClient,
  userId: string,
  body: {
    organizationName: string;
    organizationAddress?: string | null;
    organizationPhone?: string | null;
    organizationEmail?: string | null;
    registrationNumber?: string | null;
    website?: string | null;
    logoUrl?: string | null;
    pricing?: {
      xrayPrice?: number | null;
      ctPrice?: number | null;
      mriPrice?: number | null;
      sonographyPrice?: number | null;
      obsSonographyPrice?: number | null;
      defaultPrice?: number | null;
    } | null;
  },
): Promise<ServiceResult<{ organizationId: string; pricing?: any }>> => {
  const env = (adminSupabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    
    // Check if user already has an organization
    const existingProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (existingProfile?.organizationId) {
      return { error: "Organization already set up", status: 409 };
    }

    try {
      // 1. Create the organization
      const [orgResult] = await db.insert(organizations).values({
        name: body.organizationName,
        address: body.organizationAddress ?? null,
        phone: body.organizationPhone ?? null,
        email: body.organizationEmail ?? null,
        logoUrl: body.logoUrl ?? null,
        registrationNumber: body.registrationNumber ?? null,
        website: body.website ?? null,
      }).returning({ id: organizations.id });

      // 2. Link organization to the doctor profile
      await db.update(profiles).set({ organizationId: orgResult.id }).where(eq(profiles.id, userId));

      // 3. Pricing Settings
      let savedPricing: any = null;
      if (body.pricing) {
        const [pricingResult] = await db.insert(organizationSettings).values({
          organizationId: orgResult.id,
          xrayPrice: String(body.pricing.xrayPrice ?? "0"),
          ctPrice: String(body.pricing.ctPrice ?? "0"),
          mriPrice: String(body.pricing.mriPrice ?? "0"),
          sonographyPrice: String(body.pricing.sonographyPrice ?? "0"),
          obsSonographyPrice: String(body.pricing.obsSonographyPrice ?? "0"),
          defaultPrice: String(body.pricing.defaultPrice ?? "0"),
        }).returning({
          xray_price: organizationSettings.xrayPrice,
          ct_price: organizationSettings.ctPrice,
          mri_price: organizationSettings.mriPrice,
          sonography_price: organizationSettings.sonographyPrice,
          obs_sonography_price: organizationSettings.obsSonographyPrice,
          default_price: organizationSettings.defaultPrice
        });
        savedPricing = pricingResult;
      }

      // 4. Seed default report templates
      const templateEntries = Object.entries(DEFAULT_REPORT_TEMPLATES).map(([type, content]) => ({
        organizationId: orgResult.id,
        reportType: type,
        templateContent: content
      }));
      await db.insert(reportTemplates).values(templateEntries);

      return {
        data: {
          organizationId: orgResult.id,
          ...(savedPricing ? { pricing: savedPricing } : {})
        }
      };
    } catch (err) {
      captureServiceError(err, "organizationSetupService", { step: "drizzleSetup" });
      return { error: "Organization setup failed", status: 500 };
    }
  }

  // Check if user already has an organization
  const { data: existingProfile } = await adminSupabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (existingProfile?.organization_id) {
    return { error: "Organization already set up", status: 409 };
  }

  // 1. Create the organization
  const { data: orgData, error: orgError } = await adminSupabase
    .from("organizations")
    .insert({
      name: body.organizationName,
      address: body.organizationAddress ?? null,
      phone: body.organizationPhone ?? null,
      email: body.organizationEmail ?? null,
      logo_url: body.logoUrl ?? null,
      registration_number: body.registrationNumber ?? null,
      website: body.website ?? null,
    })
    .select("id")
    .single();

  if (orgError || !orgData) {
    captureServiceError(orgError ?? new Error("No orgData returned"), "organizationSetupService", { step: "orgInsert" });
    return { error: orgError?.message ?? "Organization setup failed", status: 500 };
  }

  // 2. Link organization to the doctor profile
  const { error: linkError } = await adminSupabase
    .from("profiles")
    .update({ organization_id: orgData.id })
    .eq("id", userId);

  if (linkError) {
    captureServiceError(linkError, "organizationSetupService", { step: "profileOrgLink" });
    await adminSupabase.from("organizations").delete().eq("id", orgData.id);
    return { error: linkError.message ?? "Failed to link organization", status: 500 };
  }

  // 3. Optionally create organization pricing settings
  let savedPricing = null;
  if (body.pricing) {
    const { data: pricingData, error: pricingError } = await adminSupabase
      .from("organization_settings")
      .insert({
        organization_id: orgData.id,
        xray_price: body.pricing.xrayPrice ?? null,
        ct_price: body.pricing.ctPrice ?? null,
        mri_price: body.pricing.mriPrice ?? null,
        sonography_price: body.pricing.sonographyPrice ?? null,
        obs_sonography_price: body.pricing.obsSonographyPrice ?? null,
        default_price: body.pricing.defaultPrice ?? null,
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

  return {
    data: {
      organizationId: orgData.id,
      ...(savedPricing ? { pricing: savedPricing } : {}),
    },
  };
};

export const getOrganizationInfoService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, profileData.organizationId),
      columns: { id: true, name: true, address: true, phone: true, email: true, logoUrl: true, registrationNumber: true, website: true, createdAt: true }
    });

    if (!org) return { error: "Organization not found", status: 404 };

    const mappedOrg = {
      id: org.id,
      name: org.name,
      address: org.address,
      phone: org.phone,
      email: org.email,
      logo_url: org.logoUrl,
      registration_number: org.registrationNumber,
      website: org.website,
      created_at: org.createdAt
    };

    return { data: { organization: mappedOrg } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const { data: org, error } = await supabase
    .from("organizations")
    .select("id, name, address, phone, email, logo_url, registration_number, website, created_at")
    .eq("id", profile.organization_id)
    .single();

  if (error || !org) {
    return { error: error?.message ?? "Organization not found", status: 404 };
  }

  return { data: { organization: org } };
};

export const updateOrganizationInfoService = async (
  supabase: SupabaseClient,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const updates: any = {};
    if (body.name !== undefined)                 updates.name                 = body.name;
    if (body.address !== undefined)              updates.address              = body.address;
    if (body.phone !== undefined)                updates.phone                = body.phone;
    if (body.email !== undefined)                updates.email                = body.email;
    if (body.logoUrl !== undefined)              updates.logoUrl              = body.logoUrl;
    if (body.registrationNumber !== undefined)   updates.registrationNumber   = body.registrationNumber;
    if (body.website !== undefined)              updates.website              = body.website;
    if (body.formFImageUrl !== undefined)        updates.formFImageUrl        = body.formFImageUrl || null;
    if (body.formFConfig !== undefined)          updates.formFConfig          = body.formFConfig;

    if (Object.keys(updates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const [updatedOrg] = await db
      .update(organizations)
      .set(updates)
      .where(eq(organizations.id, profileData.organizationId))
      .returning({
        id: organizations.id,
        name: organizations.name,
        address: organizations.address,
        phone: organizations.phone,
        email: organizations.email,
        logo_url: organizations.logoUrl,
        registration_number: organizations.registrationNumber,
        website: organizations.website,
        form_f_image_url: organizations.formFImageUrl,
        form_f_config: organizations.formFConfig
      });

    if (!updatedOrg) return { error: "Unable to update organization", status: 500 };

    await db.insert(activityLogs).values({
      organizationId: profileData.organizationId,
      userId: userId,
      action: "updated_organization_info",
      entityType: "organization",
      entityId: profileData.organizationId,
      details: { fields: Object.keys(updates) }
    });

    return { data: { message: "Organization updated", organization: updatedOrg } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const sbUpdates: any = {};
  if (body.name !== undefined)                 sbUpdates.name                 = body.name;
  if (body.address !== undefined)              sbUpdates.address              = body.address;
  if (body.phone !== undefined)                sbUpdates.phone                = body.phone;
  if (body.email !== undefined)                sbUpdates.email                = body.email;
  if (body.logoUrl !== undefined)              sbUpdates.logo_url             = body.logoUrl;
  if (body.registrationNumber !== undefined)   sbUpdates.registration_number  = body.registrationNumber;
  if (body.website !== undefined)              sbUpdates.website              = body.website;
  if (body.formFImageUrl !== undefined)        sbUpdates.form_f_image_url     = body.formFImageUrl || null;
  if (body.formFConfig !== undefined)          sbUpdates.form_f_config        = body.formFConfig;

  if (Object.keys(sbUpdates).length === 0) {
    return { error: "No fields to update", status: 400 };
  }

  const { data, error } = await supabase
    .from("organizations")
    .update(sbUpdates)
    .eq("id", profile.organization_id)
    .select("id, name, address, phone, email, logo_url, registration_number, website, form_f_image_url, form_f_config")
    .single();

  if (error || !data) {
    return { error: error?.message ?? "Unable to update organization", status: 500 };
  }

  // Log activity
  await supabase.from("activity_logs").insert({
    organization_id: profile.organization_id,
    user_id: userId,
    action: "updated_organization_info",
    entity_type: "organization",
    entity_id: profile.organization_id,
    details: { fields: Object.keys(sbUpdates) }
  });

  return { data: { message: "Organization updated", organization: data } };
};

export const getPricingService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const settings = await db.query.organizationSettings.findFirst({
      where: eq(organizationSettings.organizationId, profileData.organizationId),
      columns: { sonographyPrice: true, obsSonographyPrice: true, ctPrice: true, mriPrice: true, xrayPrice: true, defaultPrice: true }
    });

    const mapped = settings ? {
      sonography_price: settings.sonographyPrice,
      obs_sonography_price: settings.obsSonographyPrice,
      ct_price: settings.ctPrice,
      mri_price: settings.mriPrice,
      xray_price: settings.xrayPrice,
      default_price: settings.defaultPrice
    } : {};

    return { data: { pricing: mapped } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const { data, error } = await supabase
    .from("organization_settings")
    .select("sonography_price, obs_sonography_price, ct_price, mri_price, xray_price, default_price")
    .eq("organization_id", profile.organization_id)
    .single();

  if (error) {
    return { error: error.message, status: 500 };
  }

  return { data: { pricing: data ?? {} } };
};

export const updatePricingService = async (
  supabase: SupabaseClient,
  userId: string,
  body: {
    sonographyPrice?: number;
    obsSonographyPrice?: number;
    ctPrice?: number;
    mriPrice?: number;
    xrayPrice?: number;
    defaultPrice?: number | null;
  },
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const upsertData = {
      organizationId: profileData.organizationId,
      sonographyPrice: String(body.sonographyPrice ?? "0"),
      obsSonographyPrice: String(body.obsSonographyPrice ?? "0"),
      ctPrice: String(body.ctPrice ?? "0"),
      mriPrice: String(body.mriPrice ?? "0"),
      xrayPrice: String(body.xrayPrice ?? "0"),
      defaultPrice: String(body.defaultPrice ?? "0"),
    };

    const [updated] = await db
      .insert(organizationSettings)
      .values(upsertData)
      .onConflictDoUpdate({
        target: organizationSettings.organizationId,
        set: upsertData
      })
      .returning({
        sonography_price: organizationSettings.sonographyPrice,
        obs_sonography_price: organizationSettings.obsSonographyPrice,
        ct_price: organizationSettings.ctPrice,
        mri_price: organizationSettings.mriPrice,
        xray_price: organizationSettings.xrayPrice,
        default_price: organizationSettings.defaultPrice
      });

    await db.insert(activityLogs).values({
      organizationId: profileData.organizationId,
      userId: userId,
      action: "updated_pricing",
      entityType: "organization",
      entityId: profileData.organizationId,
      details: { 
        fields: Object.keys(body).filter(k => (body as any)[k] !== undefined)
      }
    });

    return { data: { message: "Pricing updated", pricing: updated } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const { data, error } = await supabase
    .from("organization_settings")
    .upsert(
      {
        organization_id: profile.organization_id,
        sonography_price: body.sonographyPrice,
        obs_sonography_price: body.obsSonographyPrice,
        ct_price: body.ctPrice,
        mri_price: body.mriPrice,
        xray_price: body.xrayPrice,
        default_price: body.defaultPrice ?? null,
      },
      { onConflict: "organization_id" },
    )
    .select("sonography_price, obs_sonography_price, ct_price, mri_price, xray_price, default_price")
    .single();

  if (error) {
    return { error: error.message, status: 500 };
  }

  // Log activity
  await supabase.from("activity_logs").insert({
    organization_id: profile.organization_id,
    user_id: userId,
    action: "updated_pricing",
    entity_type: "organization",
    entity_id: profile.organization_id,
    details: { 
      fields: Object.keys(body).filter(k => body[k as keyof typeof body] !== undefined)
    }
  });

  return { data: { message: "Pricing updated", pricing: data } };
};

export const getOrganizationDashboardService = async (
  supabase: SupabaseClient,
  userId: string,
  period: string,
  dateStr: string,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    let start: Date, end: Date;
    const d = new Date(dateStr);

    switch (period) {
      case "yearly": {
        const year = d.getFullYear();
        start = new Date(`${year}-01-01T00:00:00.000+05:30`);
        end   = new Date(`${year}-12-31T23:59:59.999+05:30`);
        break;
      }
      case "monthly": {
        const year  = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const lastDay = new Date(year, d.getMonth() + 1, 0).getDate();
        start = new Date(`${year}-${month}-01T00:00:00.000+05:30`);
        end   = new Date(`${year}-${month}-${lastDay}T23:59:59.999+05:30`);
        break;
      }
      default: { // daily
        start = new Date(`${dateStr}T00:00:00.000+05:30`);
        end   = new Date(`${dateStr}T23:59:59.999+05:30`);
      }
    }

    // Financial Year Logic
    const currentMonth = d.getMonth();
    const fyStartYear  = currentMonth >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    const fyStart = new Date(`${fyStartYear}-04-01T00:00:00.000+05:30`);
    const fyEnd   = new Date(`${fyStartYear + 1}-03-31T23:59:59.999+05:30`);
    const periodCases = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.organizationId, profileData.organizationId),
        eq(casesSchema.isDeleted, false),
        gte(casesSchema.createdAt, start),
        lte(casesSchema.createdAt, end)
      ),
      columns: { id: true, serviceType: true, amount: true, paymentMode: true, referredBy: true, createdAt: true }
    });

    const fyCases = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.organizationId, profileData.organizationId),
        eq(casesSchema.isDeleted, false),
        gte(casesSchema.createdAt, fyStart),
        lte(casesSchema.createdAt, fyEnd)
      ),
      columns: { id: true, amount: true, referredBy: true, createdAt: true }
    });

    const totalCollection = fyCases.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);

    const [{ count: patientCount }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(patientsSchema)
      .where(eq(patientsSchema.organizationId, profileData.organizationId));

    const staffProfilesList = await db.query.profiles.findMany({
      where: and(
        eq(profiles.organizationId, profileData.organizationId),
        eq(profiles.role, "staff")
      ),
      columns: { salary: true }
    });

    const staffExpense = staffProfilesList.reduce((sum: number, s: any) => sum + Number(s.salary ?? 0), 0);

    const refDoctors = await db.query.referralDoctors.findMany({
      where: eq(referralDoctorsSchema.organizationId, profileData.organizationId),
      columns: { doctorName: true, referralPercentage: true }
    });

    let referralExpense = 0;
    for (const doc of refDoctors) {
      const docCases = fyCases.filter((c: any) => c.referredBy?.toLowerCase() === doc.doctorName?.toLowerCase());
      const docTotal = docCases.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);
      referralExpense += (docTotal * Number(doc.referralPercentage ?? 0)) / 100;
    }

    const netCollection = totalCollection - staffExpense - referralExpense;

    const serviceBreakdown: Record<string, { count: number; amount: number }> = {};
    for (const c of periodCases) {
      const st = c.serviceType || "Unknown";
      if (!serviceBreakdown[st]) serviceBreakdown[st] = { count: 0, amount: 0 };
      serviceBreakdown[st].count++;
      serviceBreakdown[st].amount += Number(c.amount ?? 0);
    }

    const weeklyStart = new Date(d);
    weeklyStart.setDate(d.getDate() - 6);
    const weeklyStartBound = new Date(`${weeklyStart.toLocaleDateString("en-CA")}T00:00:00.000+05:30`);

    const weeklyCases = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.organizationId, profileData.organizationId),
        eq(casesSchema.isDeleted, false),
        gte(casesSchema.createdAt, weeklyStartBound),
        lte(casesSchema.createdAt, new Date(dateStr + "T23:59:59.999+05:30"))
      ),
      columns: { createdAt: true }
    });

    const weeklyTrendMap: Record<string, number> = {};
    for (const c of weeklyCases) {
      const date = new Date(c.createdAt || "");
      const istTime = date.getTime() + (5.5 * 60 * 60 * 1000);
      const istDate = new Date(istTime).toISOString().slice(0, 10);
      weeklyTrendMap[istDate] = (weeklyTrendMap[istDate] || 0) + 1;
    }
    const weeklyTrend = Object.entries(weeklyTrendMap).map(([date, count]) => ({ date, count }));

    return {
      data: {
        period,
        date: dateStr,
        totalCollection,
        patientCount: patientCount ?? 0,
        staffExpense,
        referralExpense: Math.round(referralExpense * 100) / 100,
        netCollection: Math.round(netCollection * 100) / 100,
        caseCount: periodCases.length,
        serviceBreakdown,
        weeklyTrend,
      }
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  let start: string, end: string;
  const d = new Date(dateStr);

  switch (period) {
    case "yearly": {
      const year = d.getFullYear();
      start = `${year}-01-01T00:00:00.000+05:30`;
      end   = `${year}-12-31T23:59:59.999+05:30`;
      break;
    }
    case "monthly": {
      const year  = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const lastDay = new Date(year, d.getMonth() + 1, 0).getDate();
      start = `${year}-${month}-01T00:00:00.000+05:30`;
      end   = `${year}-${month}-${lastDay}T23:59:59.999+05:30`;
      break;
    }
    default: { // daily
      start = `${dateStr}T00:00:00.000+05:30`;
      end   = `${dateStr}T23:59:59.999+05:30`;
    }
  }

  // Financial Year Logic (April 1 to March 31)
  const currentMonth = d.getMonth();
  const fyStartYear  = currentMonth >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const fyStart = `${fyStartYear}-04-01T00:00:00.000+05:30`;
  const fyEnd   = `${fyStartYear + 1}-03-31T23:59:59.999+05:30`;

  const { data: periodCases, error: periodCasesError } = await supabase
    .from("cases")
    .select("id, service_type, amount, payment_mode, referred_by, created_at")
    .eq("organization_id", profile.organization_id)
    .eq("is_deleted", false)
    .gte("created_at", start)
    .lte("created_at", end);

  if (periodCasesError) {
    captureServiceError(periodCasesError, "getOrganizationDashboardService", { step: "periodCases" });
    return { error: periodCasesError.message, status: 500 };
  }

  const { data: fyCases, error: fyCasesError } = await supabase
    .from("cases")
    .select("id, amount, referred_by, created_at")
    .eq("organization_id", profile.organization_id)
    .eq("is_deleted", false)
    .gte("created_at", fyStart)
    .lte("created_at", fyEnd);

  if (fyCasesError) {
    captureServiceError(fyCasesError, "getOrganizationDashboardService", { step: "fyCases" });
    return { error: fyCasesError.message, status: 500 };
  }

  const allPeriodCases = periodCases ?? [];
  const allFyCases     = fyCases     ?? [];

  const totalCollection = allFyCases.reduce((sum, c) => sum + Number(c.amount ?? 0), 0);

  const { count: patientCount } = await supabase
    .from("patients")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", profile.organization_id);

  const { data: staffProfiles } = await supabase
    .from("profiles")
    .select("salary")
    .eq("organization_id", profile.organization_id)
    .eq("role", "staff");

  const staffExpense = (staffProfiles ?? []).reduce(
    (sum, s) => sum + Number(s.salary ?? 0),
    0,
  );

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

  // Service breakdown (selected period)
  const serviceBreakdown: Record<string, { count: number; amount: number }> = {};
  for (const caseItem of allPeriodCases) {
    const st = caseItem.service_type;
    if (!serviceBreakdown[st]) serviceBreakdown[st] = { count: 0, amount: 0 };
    serviceBreakdown[st].count++;
    serviceBreakdown[st].amount += Number(caseItem.amount ?? 0);
  }

  // Weekly trend (past 7 days)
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
    const date    = new Date(c.created_at);
    const istTime = date.getTime() + (5.5 * 60 * 60 * 1000);
    const istDate = new Date(istTime).toISOString().slice(0, 10);
    weeklyTrendMap[istDate] = (weeklyTrendMap[istDate] || 0) + 1;
  }
  const weeklyTrend = Object.entries(weeklyTrendMap).map(([date, count]) => ({ date, count }));

  return {
    data: {
      period,
      date: dateStr,
      totalCollection,
      patientCount:     patientCount ?? 0,
      staffExpense,
      referralExpense:  Math.round(referralExpense  * 100) / 100,
      netCollection:    Math.round(netCollection    * 100) / 100,
      caseCount:        allPeriodCases.length,
      serviceBreakdown,
      weeklyTrend,
    },
  };
};

export const getReportTemplatesService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const templates = await db.query.reportTemplates.findMany({
      where: eq(reportTemplates.organizationId, profileData.organizationId),
      orderBy: [sql`${reportTemplates.reportType}`]
    });

    const mapped = templates.map((t: any) => ({
      id: t.id,
      report_type: t.reportType,
      template_content: t.templateContent,
      updated_at: t.updatedAt
    }));

    return { data: { templates: mapped } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const { data, error } = await supabase
    .from("report_templates")
    .select("id, report_type, template_content, updated_at")
    .eq("organization_id", profile.organization_id)
    .order("report_type");

  if (error) {
    captureServiceError(error, "getReportTemplatesService");
    return { error: error.message, status: 500 };
  }

  return { data: { templates: data ?? [] } };
};

export const upsertReportTemplateService = async (
  supabase: SupabaseClient,
  userId: string,
  reportType: string,
  templateContent: string,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const upsertData = {
      organizationId: profileData.organizationId,
      reportType,
      templateContent
    };

    const [saved] = await db
      .insert(reportTemplates)
      .values(upsertData)
      .onConflictDoUpdate({
        target: [reportTemplates.organizationId, reportTemplates.reportType],
        set: upsertData
      })
      .returning({
        id: reportTemplates.id,
        report_type: reportTemplates.reportType,
        template_content: reportTemplates.templateContent,
        updated_at: reportTemplates.updatedAt
      });

    await db.insert(activityLogs).values({
      organizationId: profileData.organizationId,
      userId: userId,
      action: "updated_report_template",
      entityType: "report_template",
      entityId: saved.id,
      details: { report_type: reportType }
    });

    return { data: { message: "Template saved", template: saved } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const { data, error } = await supabase
    .from("report_templates")
    .upsert(
      {
        organization_id: profile.organization_id,
        report_type: reportType,
        template_content: templateContent,
      },
      { onConflict: "organization_id,report_type" },
    )
    .select("id, report_type, template_content, updated_at")
    .single();

  if (error) {
    captureServiceError(error, "upsertReportTemplateService");
    return { error: error.message, status: 500 };
  }

  // Log activity
  await supabase.from("activity_logs").insert({
    organization_id: profile.organization_id,
    user_id: userId,
    action: "updated_report_template",
    entity_type: "report_template",
    entity_id: data.id,
    details: { report_type: reportType }
  });

  return { data: { message: "Template saved", template: data } };
};

export const listStaffService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const staff = await db.query.profiles.findMany({
      where: and(
        eq(profiles.organizationId, profileData.organizationId),
        eq(profiles.role, "staff")
      ),
      columns: { id: true, username: true, firstName: true, lastName: true, phone: true, salary: true, role: true, changePasswordOnLogin: true, createdAt: true },
      orderBy: [sql`${profiles.createdAt} DESC`]
    });

    const mapped = staff.map((s: any) => ({
      id: s.id,
      username: s.username,
      first_name: s.firstName,
      last_name: s.lastName,
      phone: s.phone,
      salary: s.salary,
      role: s.role,
      change_password_on_login: s.changePasswordOnLogin,
      created_at: s.createdAt
    }));

    return { data: { staff: mapped } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "No organization linked", status: 404 };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, first_name, last_name, phone, salary, role, change_password_on_login, created_at")
    .eq("organization_id", profile.organization_id)
    .eq("role", "staff")
    .order("created_at", { ascending: false });

  if (error) {
    captureServiceError(error, "listStaffService");
    return { error: error.message, status: 500 };
  }

  return { data: { staff: data ?? [] } };
};

export const createStaffService = async (
  adminSupabase: SupabaseClient,
  callerId: string,
  body: {
    username: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string | null;
    salary?: number | null;
    changePasswordOnLogin?: boolean;
  },
): Promise<ServiceResult<any>> => {
  const env = (adminSupabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const callerProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, callerId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile) {
      return { error: "Unable to resolve your profile", status: 500 };
    }

    if (callerProfile.role !== "doctor" && callerProfile.role !== "admin") {
      return { error: "Forbidden — only doctors/admins can create staff", status: 403 };
    }

    if (!callerProfile.organizationId) {
      return { error: "You must belong to an organization before creating staff", status: 400 };
    }

    const existing = await db.query.profiles.findFirst({
      where: and(
        eq(profiles.organizationId, callerProfile.organizationId),
        eq(profiles.username, body.username)
      ),
      columns: { id: true }
    });

    if (existing) {
      return { error: "Username already taken in this organization", status: 409 };
    }

    const orgSuffix   = String(callerProfile.organizationId).replace(/-/g, "");
    const pseudoEmail = `${body.username}.${orgSuffix}@staff.ultracare.internal`;

    const { data: authData, error: authError } = await adminSupabase.auth.admin.createUser({
      email: pseudoEmail,
      password: body.password,
      email_confirm: true,
    });

    if (authError || !authData.user) {
      captureServiceError(authError ?? new Error("No auth user returned"), "createStaffService", { step: "authCreate" });
      return { error: authError?.message ?? "Unable to create staff user", status: 400 };
    }

    try {

      const [staffProfile] = await db.insert(profiles).values({
        id: authData.user.id,
        email: pseudoEmail,
        username: body.username,
        firstName: body.firstName,
        lastName: body.lastName,
        phone: body.phone ?? null,
        salary: body.salary ? String(body.salary) : null,
        role: "staff",
        organizationId: callerProfile.organizationId,
        changePasswordOnLogin: body.changePasswordOnLogin ?? false,
      }).returning({
        id: profiles.id,
        username: profiles.username,
        first_name: profiles.firstName,
        last_name: profiles.lastName,
        phone: profiles.phone,
        salary: profiles.salary,
        role: profiles.role,
        organization_id: profiles.organizationId,
        change_password_on_login: profiles.changePasswordOnLogin
      });

      return {
        data: {
          message: "Staff user created successfully",
          user: { id: authData.user.id, username: body.username },
          profile: staffProfile,
        },
      };
    } catch (insertError: any) {
      captureServiceError(insertError, "createStaffService", { step: "profileInsert" });
      await adminSupabase.auth.admin.deleteUser(authData.user.id);
      return { error: insertError.message ?? "Profile setup failed", status: 500 };
    }
  }

  const { data: callerProfile, error: profileError } = await adminSupabase
    .from("profiles")
    .select("organization_id, role")
    .eq("id", callerId)
    .single();

  if (profileError || !callerProfile) {
    return { error: "Unable to resolve your profile", status: 500 };
  }

  if (callerProfile.role !== "doctor" && callerProfile.role !== "admin") {
    return { error: "Forbidden — only doctors/admins can create staff", status: 403 };
  }

  if (!callerProfile.organization_id) {
    return { error: "You must belong to an organization before creating staff", status: 400 };
  }

  // Check if username already exists in this organization
  const { data: existing } = await adminSupabase
    .from("profiles")
    .select("id")
    .eq("organization_id", callerProfile.organization_id)
    .eq("username", body.username)
    .maybeSingle();

  if (existing) {
    return { error: "Username already taken in this organization", status: 409 };
  }

  // Organization-specific pseudo-email so the same username in different orgs gets a unique auth identity
  const orgSuffix   = String(callerProfile.organization_id).replace(/-/g, "");
  const pseudoEmail = `${body.username}.${orgSuffix}@staff.ultracare.internal`;

  const { data: authData, error: authError } = await adminSupabase.auth.admin.createUser({
    email: pseudoEmail,
    password: body.password,
    email_confirm: true,
  });

  if (authError || !authData.user) {
    captureServiceError(authError ?? new Error("No auth user returned"), "createStaffService", { step: "authCreate" });
    return { error: authError?.message ?? "Unable to create staff user", status: 400 };
  }

  const { data: staffProfile, error: insertError } = await adminSupabase
    .from("profiles")
    .insert({
      id: authData.user.id,
      email: pseudoEmail,
      username: body.username,
      first_name: body.firstName,
      last_name: body.lastName,
      phone: body.phone ?? null,
      salary: body.salary ?? null,
      role: "staff",
      organization_id: callerProfile.organization_id,
      change_password_on_login: body.changePasswordOnLogin ?? false,
    })
    .select("id, username, first_name, last_name, phone, salary, role, organization_id, change_password_on_login")
    .single();

  if (insertError) {
    captureServiceError(insertError, "createStaffService", { step: "profileInsert" });
    await adminSupabase.auth.admin.deleteUser(authData.user.id);
    return { error: insertError.message ?? "Profile setup failed", status: 500 };
  }

  return {
    data: {
      message: "Staff user created successfully",
      user: { id: authData.user.id, username: body.username },
      profile: staffProfile,
    },
  };
};

export const deleteStaffService = async (
  adminSupabase: SupabaseClient,
  callerId: string,
  staffId: string,
): Promise<ServiceResult<any>> => {
  const env = (adminSupabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const callerProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, callerId),
      columns: { organizationId: true }
    });

    const targetProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, staffId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId || !targetProfile) {
      return { error: "Staff member not found", status: 404 };
    }

    if (callerProfile.organizationId !== targetProfile.organizationId) {
      return { error: "Forbidden", status: 403 };
    }

    if (targetProfile.role !== "staff") {
      return { error: "Can only delete staff accounts", status: 400 };
    }

    const { error } = await adminSupabase.auth.admin.deleteUser(staffId);

    if (error) {
      captureServiceError(error, "deleteStaffService");
      return { error: error.message ?? "Unable to delete staff", status: 500 };
    }

    await db.insert(activityLogs).values({
      organizationId: callerProfile.organizationId,
      userId: callerId,
      action: "deleted_staff",
      entityType: "organization",
      entityId: callerProfile.organizationId,
      details: { deleted_staff_id: staffId }
    });

    return { data: { message: "Staff member deleted successfully" } };
  }

  const { data: callerProfile } = await adminSupabase
    .from("profiles")
    .select("organization_id")
    .eq("id", callerId)
    .single();

  const { data: targetProfile } = await adminSupabase
    .from("profiles")
    .select("organization_id, role")
    .eq("id", staffId)
    .single();
  if (!callerProfile?.organization_id || !targetProfile) {
    return { error: "Staff member not found", status: 404 };
  }

  if (callerProfile.organization_id !== targetProfile.organization_id) {
    return { error: "Forbidden", status: 403 };
  }

  if (targetProfile.role !== "staff") {
    return { error: "Can only delete staff accounts", status: 400 };
  }

  // Delete the auth user (cascade deletes the profile)
  const { error } = await adminSupabase.auth.admin.deleteUser(staffId);

  if (error) {
    captureServiceError(error, "deleteStaffService");
    return { error: error.message ?? "Unable to delete staff", status: 500 };
  }

  // Log activity
  await adminSupabase.from("activity_logs").insert({
    organization_id: callerProfile.organization_id,
    user_id: callerId,
    action: "deleted_staff",
    entity_type: "staff",
    entity_id: staffId,
    details: { deleted_staff_id: staffId }
  });

  return { data: { message: "Staff member deleted successfully" } };
};

// Default report templates that are seeded when an organization is created
export const DEFAULT_REPORT_TEMPLATES: Record<string, string> = {
  "Sonography": `ULTRASONOGRAPHY OF ABDOMEN (TA/TVS)

LIVER: is normal in size and parenchymal echotexture. No evidence of focal lesion. HBR and portal radicals are normal. Portal vein and CBD appears normal.

GALL BLADDER: is partially distended, under vision appears normal.

SPLEEN: appears normal in size and parenchymal echotexture. No evidence of focal lesion.

PANCREAS: under vision appears normal.

BOTH KIDNEYS: Rt kidney measures: __ x __ mm, Lt kidney measures: __ x __ mm. Cortical echotexture is normal. No evidence of calculi or hydronephrosis.

URINARY BLADDER: under vision appears normal.

UTERUS: is normal in size and echotexture. Endometrial thickness: __ mm.

BOTH OVARIES: appear normal.

NO FREE FLUID IN PERITONEAL CAVITY.

IMPRESSION:
`,

  "Obs. Sonography": `OBSTETRIC ULTRASONOGRAPHY

SINGLE LIVE INTRAUTERINE PREGNANCY IS SEEN.

FETAL PRESENTATION: Cephalic / Breech / Transverse
FETAL HEART: Regular cardiac activity seen. FHR: __ bpm.
FETAL MOVEMENTS: Present.

BIOMETRY:
  BPD: __ mm (__ weeks __ days)
  HC: __ mm (__ weeks __ days)
  AC: __ mm (__ weeks __ days)
  FL: __ mm (__ weeks __ days)
  EFW: __ grams

PLACENTA: Located at __ position, Grade __. 
AMNIOTIC FLUID: Adequate. AFI: __ cm.
CORD: Three vessel cord seen.

CERVIX: Appears normal. Cervical length: __ mm.

IMPRESSION:
  Single live intrauterine pregnancy of approximately __ weeks __ days.
  EDD: __/__/____
`,

  "X-Ray": `X-RAY REPORT

REGION: __
VIEW: AP / PA / Lateral

FINDINGS:
  Bones: Appear normal in alignment and density. No evidence of fracture or dislocation.
  Joint spaces: Appear normal and well maintained.
  Soft tissues: Appear normal.
  
  (For Chest X-Ray):
  Heart: Normal in size and configuration. CTR is within normal limits.
  Lungs: Both lung fields appear clear. No evidence of consolidation, effusion, or pneumothorax.
  Mediastinum: Appears normal. Trachea is central.
  Diaphragm: Both domes appear normal.
  Costophrenic angles: Clear bilaterally.

IMPRESSION:
`,

  "C.T.": `CT SCAN REPORT

REGION: __
TECHNIQUE: Non-contrast / Contrast enhanced CT scan of __ region.
CONTRAST: __ mL of non-ionic iodinated contrast administered IV (if applicable).

FINDINGS:

  BRAIN (if applicable):
  Grey-white matter differentiation is normal. No evidence of intra or extra-axial hemorrhage. Ventricular system is normal in size and configuration. Midline structures are normal. No mass effect or shift.

  CHEST (if applicable):
  Lung parenchyma appears normal. No consolidation, ground glass opacity, or mass lesion. Mediastinal structures appear normal. No significant lymphadenopathy.

  ABDOMEN (if applicable):
  Liver, Spleen, Pancreas, Both kidneys appear normal. No mass lesion or collection noted. Bowel loops appear normal.

IMPRESSION:
`,

  "M.R.I.": `MRI REPORT

REGION: __
TECHNIQUE: MRI of __ region was performed using T1W, T2W, FLAIR, DWI sequences in axial, sagittal, and coronal planes.
CONTRAST: __ (if applicable)

FINDINGS:

  BRAIN (if applicable):
  Grey-white matter differentiation is normal. No abnormal signal intensity lesion noted. Ventricular system is normal. Midline structures are normal. No diffusion restriction. Posterior fossa structures appear normal.

  SPINE (if applicable):
  Vertebral bodies show normal alignment and signal intensity. Intervertebral discs show normal signal and height. Spinal cord shows normal signal intensity. No evidence of disc herniation or canal stenosis.

  JOINT (if applicable):
  Ligaments appear intact. Menisci show normal signal intensity and morphology. Articular cartilage appears normal. No joint effusion. Surrounding soft tissues appear normal.

IMPRESSION:
`,
};