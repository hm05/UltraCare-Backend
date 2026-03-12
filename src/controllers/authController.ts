import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  loginSchema,
  registerSchema,
  organizationSetupSchema,
  createStaffSchema,
  staffLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../schemas/auth";

type AppContext = Context<AppBindings>;

// Default report templates that are seeded when an organization is created
const DEFAULT_REPORT_TEMPLATES: Record<string, string> = {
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

export const loginHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = loginSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const { email, password } = parseResult.data;
    const supabase = getSupabase(c.env);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      const msg = error.message || "";
      // Provide a clearer message when the email has not been verified yet
      if (msg.toLowerCase().includes("email not confirmed")) {
        return c.json({ error: "Please verify your email before login" }, 401);
      }
      return c.json({ error: msg || "Invalid email or password" }, 401);
    }

    // Get profile to check if org setup is complete
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, first_name, last_name, role, organization_id")
      .eq("id", data.user.id)
      .single();

    const organizationSetupRequired = !profile?.organization_id;

    return c.json({
      accessToken: data.session.access_token,
      expiresIn: data.session.expires_in,
      user: {
        id: data.user.id,
        email: data.user.email,
        role: profile?.role ?? "doctor",
        firstName: profile?.first_name,
        lastName: profile?.last_name,
        organizationId: profile?.organization_id,
      },
      organizationSetupRequired,
    });
  } catch (err) {
    console.error("Login handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const registerHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = registerSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const { email, password, firstName, lastName, phone } = parseResult.data;
    const supabase = getSupabase(c.env);

    const { data, error } = await supabase.auth.signUp({ email, password });

    if (error || !data.user) {
      console.error("Auth signup error:", error);
      return c.json({ error: error?.message ?? "Signup failed" }, 400);
    }

    const adminSupabase = getSupabaseAdmin(c.env);

    // Create doctor profile (no org yet — will be set during org setup)
    const { error: profileError } = await adminSupabase
      .from("profiles")
      .insert({
        id: data.user.id,
        email,
        first_name: firstName,
        last_name: lastName,
        phone: phone ?? null,
        role: "doctor",
        organization_id: null,
      });

    if (profileError) {
      console.error("Profile insert error:", profileError);
      await adminSupabase.auth.admin.deleteUser(data.user.id);
      return c.json({ error: profileError.message ?? "Profile setup failed" }, 500);
    }

    return c.json(
      {
        message: "Registration successful. Please verify your email and then set up your organization.",
        userId: data.user.id,
      },
      201,
    );
  } catch (err) {
    console.error("Register handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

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

export const staffForgotPasswordHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = forgotPasswordSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const { email } = parseResult.data;
    const supabase = getSupabase(c.env);

    const { data, error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      console.error("Forgot password error:", error);
      return c.json({ error: error.message ?? "Unable to send reset email" }, 400);
    }

    return c.json(
      {
        message: "If an account exists for this email, a password reset link has been sent.",
        data,
      },
      200,
    );
  } catch (err) {
    console.error("Forgot password handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const adminResetPasswordHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = resetPasswordSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const { userId, newPassword } = parseResult.data;
    const adminSupabase = getSupabaseAdmin(c.env);

    const { data, error } = await adminSupabase.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      console.error("Admin reset password error:", error);
      return c.json({ error: error.message ?? "Unable to reset password" }, 400);
    }

    return c.json({ message: "Password reset successfully.", userId: data.user?.id }, 200);
  } catch (err) {
    console.error("Admin reset password handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Staff Login — accepts username + password.
 */
export const staffLoginHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = staffLoginSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json({ error: "Validation failed", details: errors }, 400);
    }

    const { username, password } = parseResult.data;
    const adminSupabase = getSupabaseAdmin(c.env);
    const supabase = getSupabase(c.env);

    // Look up all staff profiles with this username (same username can exist in different orgs with different org-specific emails)
    const { data: profiles, error: profileError } = await adminSupabase
      .from("profiles")
      .select("id, email, role, organization_id, first_name, last_name, change_password_on_login")
      .eq("username", username)
      .eq("role", "staff");

    if (profileError || !profiles?.length) {
      return c.json({ error: "Invalid username or password" }, 401);
    }

    // Try signing in with each profile's org-specific email until one succeeds
    for (const profile of profiles) {
      const email = profile.email;
      if (!email) continue;

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (!error && data?.session) {
        return c.json({
          accessToken: data.session.access_token,
          expiresIn: data.session.expires_in,
          user: {
            id: data.user.id,
            email: data.user.email,
            role: profile.role,
            firstName: profile.first_name,
            lastName: profile.last_name,
            organizationId: profile.organization_id,
          },
          changePasswordRequired: profile.change_password_on_login,
        });
      }
    }

    return c.json({ error: "Invalid username or password" }, 401);
  } catch (err) {
    console.error("staffLogin handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Create Staff — doctor/admin creates a new staff member.
 */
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
