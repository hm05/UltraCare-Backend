import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { hashPassword } from "../utils/crypto";
import { 
  users, 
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
  env: Env,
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
  const db = getDrizzle(env);
  
  // Check if user already has an organization
  const existingProfile = await db.query.users.findFirst({
    where: eq(users.id, userId),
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

        email: body.organizationEmail ?? null,
        logoUrl: body.logoUrl ?? null,
        registrationNumber: body.registrationNumber ?? null,
        website: body.website ?? null,
      }).returning({ id: organizations.id });

      // 2. Link organization to the doctor profile
      await db.update(users).set({ organizationId: orgResult.id }).where(eq(users.id, userId));

      // 3. Pricing Settings
      let savedPricing: any = null;
      if (body.pricing) {
        const [pricingResult] = await db.insert(organizationSettings).values({
          organizationId: orgResult.id,
          servicesPricing: {
            xrayPrice: String(body.pricing.xrayPrice ?? "0"),
            ctPrice: String(body.pricing.ctPrice ?? "0"),
            mriPrice: String(body.pricing.mriPrice ?? "0"),
            sonographyPrice: String(body.pricing.sonographyPrice ?? "0"),
            obsSonographyPrice: String(body.pricing.obsSonographyPrice ?? "0"),
          }
        }).returning();
        savedPricing = {
          xray_price: (pricingResult.servicesPricing as any)?.xrayPrice,
          ct_price: (pricingResult.servicesPricing as any)?.ctPrice,
          mri_price: (pricingResult.servicesPricing as any)?.mriPrice,
          sonography_price: (pricingResult.servicesPricing as any)?.sonographyPrice,
          obs_sonography_price: (pricingResult.servicesPricing as any)?.obsSonographyPrice,
        };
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
};

export const getOrganizationInfoService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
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
};

export const updateOrganizationInfoService = async (
  env: Env,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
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
};

export const getPricingService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { organizationId: true }
  });

  if (!profileData?.organizationId) {
    return { error: "No organization linked", status: 404 };
  }

  const settings = await db.query.organizationSettings.findFirst({
    where: eq(organizationSettings.organizationId, profileData.organizationId),
    columns: { servicesPricing: true }
  });

  const mapped = settings ? {
    sonography_price: (settings.servicesPricing as any)?.sonographyPrice,
    obs_sonography_price: (settings.servicesPricing as any)?.obsSonographyPrice,
    ct_price: (settings.servicesPricing as any)?.ctPrice,
    mri_price: (settings.servicesPricing as any)?.mriPrice,
    xray_price: (settings.servicesPricing as any)?.xrayPrice,
  } : {};

  return { data: { pricing: mapped } };
};

export const updatePricingService = async (
  env: Env,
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
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { organizationId: true }
  });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const upsertData = {
      organizationId: profileData.organizationId,
      servicesPricing: {
        sonographyPrice: String(body.sonographyPrice ?? "0"),
        obsSonographyPrice: String(body.obsSonographyPrice ?? "0"),
        ctPrice: String(body.ctPrice ?? "0"),
        mriPrice: String(body.mriPrice ?? "0"),
        xrayPrice: String(body.xrayPrice ?? "0"),
      }
    };

    const [updated] = await db
      .insert(organizationSettings)
      .values(upsertData)
      .onConflictDoUpdate({
        target: organizationSettings.organizationId,
        set: upsertData
      })
      .returning({
        sonography_price: (organizationSettings.servicesPricing as any)?.sonographyPrice,
        obs_sonography_price: (organizationSettings.servicesPricing as any)?.obsSonographyPrice,
        ct_price: (organizationSettings.servicesPricing as any)?.ctPrice,
        mri_price: (organizationSettings.servicesPricing as any)?.mriPrice,
        xray_price: (organizationSettings.servicesPricing as any)?.xrayPrice,
        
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
};

export const getOrganizationDashboardService = async (
  env: Env,
  userId: string,
  period: string,
  dateStr: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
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

    const [{ count: staffCount }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(and(
        eq(users.organizationId, profileData.organizationId),
        eq(users.role, "staff")
      ));

    const staffExpense = 0; // salary lives on the staff HR table, not users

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
};

export const getReportTemplatesService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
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
};

export const upsertReportTemplateService = async (
  env: Env,
  userId: string,
  reportType: string,
  templateContent: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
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
};

export const listUserService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const profileData = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { organizationId: true }
  });

    if (!profileData?.organizationId) {
      return { error: "No organization linked", status: 404 };
    }

    const staff = await db.query.users.findMany({
      where: and(
        eq(users.organizationId, profileData.organizationId),
        eq(users.role, "staff")
      ),
      columns: { id: true, username: true, role: true, changePasswordOnLogin: true, createdAt: true },
      orderBy: [sql`${users.createdAt} DESC`]
    });

    const mapped = staff.map((s: any) => ({
      id: s.id,
      username: s.username,
      role: s.role,
      change_password_on_login: s.changePasswordOnLogin,
      created_at: s.createdAt
    }));

    return { data: { users: mapped } };
};

export const createUserService = async (
  env: Env,
  callerId: string,
  body: {
    username: string;
    displayName?: string;
    password: string;
    changePasswordOnLogin?: boolean;
  },
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const callerProfile = await db.query.users.findFirst({
    where: eq(users.id, callerId),
    columns: { organizationId: true, role: true }
  });

  if (!callerProfile) {
    return { error: "Unable to resolve your profile", status: 500 };
  }

  if (callerProfile.role !== "doctor" && callerProfile.role !== "admin") {
    return { error: "Forbidden — only doctors/admins can create users", status: 403 };
  }

  if (!callerProfile.organizationId) {
    return { error: "You must belong to an organization before creating users", status: 400 };
  }

  const existing = await db.query.users.findFirst({
    where: and(
      eq(users.organizationId, callerProfile.organizationId),
      eq(users.username, body.username)
    ),
    columns: { id: true }
  });

  if (existing) {
    return { error: "Username already taken in this organization", status: 409 };
  }

  try {
    const orgSuffix   = String(callerProfile.organizationId).replace(/-/g, "");
    const pseudoEmail = `${body.username}.${orgSuffix}@staff.ultracare.internal`;
    const passwordHash = await hashPassword(body.password);

    const [staffProfile] = await db.insert(users).values({
      email: pseudoEmail,
      passwordHash,
      username: body.displayName || body.username,
      role: "staff",
      organizationId: callerProfile.organizationId,
      changePasswordOnLogin: body.changePasswordOnLogin ?? false,
    }).returning({
      id: users.id,
      username: users.username,
      role: users.role,
      organization_id: users.organizationId,
      change_password_on_login: users.changePasswordOnLogin
    });

    return {
      data: {
        message: "User created successfully",
        user: { id: staffProfile.id, username: body.username },
        profile: staffProfile,
      },
    };
  } catch (insertError: any) {
    captureServiceError(insertError, "createUserService", { step: "profileInsert" });
    return { error: insertError.message ?? "Profile setup failed", status: 500 };
  }
};

export const deleteUserService = async (
  env: Env,
  callerId: string,
  targetUserId: string,
): Promise<ServiceResult<any>> => {
  const db = getDrizzle(env);
  const callerProfile = await db.query.users.findFirst({
    where: eq(users.id, callerId),
    columns: { organizationId: true }
  });

  const targetProfile = await db.query.users.findFirst({
    where: eq(users.id, targetUserId),
    columns: { organizationId: true, role: true }
  });

  if (!callerProfile?.organizationId || !targetProfile) {
    return { error: "User not found", status: 404 };
  }

  if (callerProfile.organizationId !== targetProfile.organizationId) {
    return { error: "Forbidden", status: 403 };
  }

  if (targetProfile.role !== "staff") {
    return { error: "Can only delete staff users", status: 400 };
  }

  try {
    await db.delete(users).where(eq(users.id, targetUserId));
  } catch (deleteError: any) {
    captureServiceError(deleteError, "deleteUserService");
    return { error: deleteError.message ?? "Unable to delete user", status: 500 };
  }

  await db.insert(activityLogs).values({
    organizationId: callerProfile.organizationId,
    userId: callerId,
    action: "deleted_staff",
    entityType: "organization",
    entityId: callerProfile.organizationId,
    details: { deleted_staff_id: targetUserId }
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