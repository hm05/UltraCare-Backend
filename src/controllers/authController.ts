import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  loginSchema,
  registerSchema,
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
