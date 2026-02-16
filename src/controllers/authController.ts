import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  loginSchema,
  registerSchema,
  createStaffSchema,
  staffLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../schemas/auth";

type AppContext = Context<AppBindings>;

export const loginHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = loginSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json(
        {
          error: "Validation failed",
          details: errors,
        },
        400,
      );
    }

    const { email, password } = parseResult.data;
    const supabase = getSupabase(c.env);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return c.json({ error: error.message }, 401);
    }

    return c.json({ user: data.user, session: data.session });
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
      return c.json(
        {
          error: "Validation failed",
          details: errors,
        },
        400,
      );
    }

    const { email, password, firstName, lastName, phone } = parseResult.data;

    const supabase = getSupabase(c.env);
    console.log("Calling supabase.auth.signUp");

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });
    console.log("signUp result:", { data, error });

    if (error || !data.user) {
      console.error("Auth signup error:", error);
      return c.json({ error: error?.message ?? "Signup failed" }, 400);
    }

    const adminSupabase = getSupabaseAdmin(c.env);
    const { error: profileError } = await adminSupabase
      .from("profiles")
      .insert({
        id: data.user.id,
        first_name: firstName,
        last_name: lastName,
        phone: phone,
      });

    if (profileError) {
      console.error("Profile insert error:", profileError);
      return c.json(
        { error: profileError.message ?? "Profile setup failed" },
        500,
      );
    }

    return c.json(
      { message: "Registration successful", user: data.user },
      201,
    );
  } catch (err) {
    console.error("Register handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const staffForgotPasswordHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = forgotPasswordSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json(
        {
          error: "Validation failed",
          details: errors,
        },
        400,
      );
    }

    const { email } = parseResult.data;
    const supabase = getSupabase(c.env);

    const { data, error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      console.error("Forgot password error:", error);
      return c.json(
        { error: error.message ?? "Unable to send reset email" },
        400,
      );
    }

    return c.json(
      {
        message:
          "If an account exists for this email, a password reset link has been sent.",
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
      return c.json(
        {
          error: "Validation failed",
          details: errors,
        },
        400,
      );
    }

    const { userId, newPassword } = parseResult.data;
    const adminSupabase = getSupabaseAdmin(c.env);

    const { data, error } =
      await adminSupabase.auth.admin.updateUserById(userId, {
        password: newPassword,
      });

    if (error) {
      console.error("Admin reset password error:", error);
      return c.json(
        { error: error.message ?? "Unable to reset password" },
        400,
      );
    }

    return c.json(
      {
        message: "Password reset successfully.",
        userId: data.user?.id,
      },
      200,
    );
  } catch (err) {
    console.error("Admin reset password handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Staff Login — accepts username + password.
 * Looks up the staff's pseudo-email via the profiles table, then authenticates.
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

    // Look up staff profile by username
    const { data: profile, error: profileError } = await adminSupabase
      .from("profiles")
      .select("id, email, role, organization_id")
      .eq("username", username)
      .eq("role", "staff")
      .single();

    if (profileError || !profile) {
      return c.json({ error: "Invalid username or password" }, 401);
    }

    // Authenticate using the pseudo-email stored for this staff user
    const pseudoEmail = profile.email;
    if (!pseudoEmail) {
      return c.json({ error: "Invalid username or password" }, 401);
    }

    const supabase = getSupabase(c.env);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: pseudoEmail,
      password,
    });

    if (error) {
      return c.json({ error: "Invalid username or password" }, 401);
    }

    return c.json({
      user: data.user,
      session: data.session,
      profile: {
        username,
        role: profile.role,
        organizationId: profile.organization_id,
      },
    });
  } catch (err) {
    console.error("staffLogin handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Create Staff — doctor/admin creates a new staff member.
 * Uses username (not email) and generates a pseudo-email for Supabase Auth.
 */
export const createStaffHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parseResult = createStaffSchema.safeParse(json);

    if (!parseResult.success) {
      const errors = parseResult.error.flatten().fieldErrors;
      return c.json(
        {
          error: "Validation failed",
          details: errors,
        },
        400,
      );
    }

    const { username, password, firstName, lastName, phone, salary } =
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
      console.error("createStaff: caller profile lookup error:", profileError);
      return c.json({ error: "Unable to resolve your profile" }, 500);
    }

    if (callerProfile.role !== "doctor" && callerProfile.role !== "admin") {
      return c.json(
        { error: "Forbidden — only doctors/admins can create staff" },
        403,
      );
    }

    if (!callerProfile.organization_id) {
      return c.json(
        { error: "You must belong to an organization before creating staff" },
        400,
      );
    }

    // Check if username already exists in this organization
    const { data: existing } = await adminSupabase
      .from("profiles")
      .select("id")
      .eq("organization_id", callerProfile.organization_id)
      .eq("username", username)
      .maybeSingle();

    if (existing) {
      return c.json(
        { error: "Username already taken in this organization" },
        409,
      );
    }

    // Generate a deterministic pseudo-email for Supabase Auth
    const pseudoEmail = `${username}@staff.ultracare.internal`;

    // Create auth user (bypasses email confirmation so the staff can log in immediately)
    const { data: authData, error: authError } =
      await adminSupabase.auth.admin.createUser({
        email: pseudoEmail,
        password,
        email_confirm: true,
      });

    if (authError || !authData.user) {
      console.error("createStaff: auth.admin.createUser error:", authError);
      return c.json(
        { error: authError?.message ?? "Unable to create staff user" },
        400,
      );
    }

    // Insert profile row with role = 'staff' under the caller's organization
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
      })
      .select(
        "id, username, first_name, last_name, phone, salary, role, organization_id",
      )
      .single();

    if (insertError) {
      console.error("createStaff: profile insert error:", insertError);
      // Clean up the orphaned auth user
      await adminSupabase.auth.admin.deleteUser(authData.user.id);
      return c.json(
        { error: insertError.message ?? "Profile setup failed" },
        500,
      );
    }

    return c.json(
      {
        message: "Staff user created successfully",
        user: {
          id: authData.user.id,
          username,
        },
        profile: staffProfile,
      },
      201,
    );
  } catch (err) {
    console.error("createStaff handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};
