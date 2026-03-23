import type { SupabaseClient } from "@supabase/supabase-js";
import type { RegisterInput } from "../schemas/auth";

// ─────────────────────────────────────────────────────────────────────────────
// Response types
// ─────────────────────────────────────────────────────────────────────────────

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  user: {
    id: string;
    email?: string;
    role: string;
    firstName?: string;
    lastName?: string;
    organizationId?: string | null;
  };
  organizationSetupRequired?: boolean;
  changePasswordRequired?: boolean;
}

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Doctor login with email and password.
 */
export const loginDoctorService = async (
  supabase: SupabaseClient,
  email: string,
  password: string,
): Promise<ServiceResult<AuthResult>> => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const msg = error.message || "";
    if (msg.toLowerCase().includes("email not confirmed")) {
      return { error: "Please verify your email before login", status: 401 };
    }
    return { error: msg || "Invalid email or password", status: 401 };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, role, organization_id")
    .eq("id", data.user.id)
    .single();

  return {
    data: {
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
      organizationSetupRequired: !profile?.organization_id,
    },
  };
};

/**
 * Doctor registration.
 */
export const registerDoctorService = async (
  supabase: SupabaseClient,
  adminSupabase: SupabaseClient,
  input: RegisterInput,
): Promise<ServiceResult<{ message: string; userId: string }>> => {
  const { email, password, firstName, lastName, phone } = input;

  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error || !data.user) {
    console.error("Auth signup error:", error);
    return { error: error?.message ?? "Signup failed", status: 500 };
  }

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
    // Rollback: delete the auth user to avoid orphan records
    await adminSupabase.auth.admin.deleteUser(data.user.id);
    return { error: profileError.message ?? "Profile setup failed", status: 500 };
  }

  return {
    data: {
      message: "Registration successful. Please verify your email and then set up your organization.",
      userId: data.user.id,
    },
  };
};

/**
 * Staff login with username and password.
 * The same username can exist across multiple orgs, so we try each matching
 * profile until one signs in successfully.
 */
export const loginStaffService = async (
  supabase: SupabaseClient,
  adminSupabase: SupabaseClient,
  username: string,
  password: string,
): Promise<ServiceResult<AuthResult>> => {
  const { data: profiles, error: profileError } = await adminSupabase
    .from("profiles")
    .select("id, email, role, organization_id, first_name, last_name, change_password_on_login")
    .eq("username", username)
    .eq("role", "staff");

  if (profileError || !profiles?.length) {
    return { error: "Invalid username or password", status: 401 };
  }

  for (const profile of profiles) {
    const email = profile.email;
    if (!email) continue;

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (!error && data?.session) {
      return {
        data: {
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
        },
      };
    }
  }

  return { error: "Invalid username or password", status: 401 };
};

/**
 * Send a password reset email.
 */
export const forgotPasswordService = async (
  supabase: SupabaseClient,
  email: string,
): Promise<ServiceResult<{ message: string; data?: any }>> => {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email);

  if (error) {
    console.error("Forgot password error:", error);
    return { error: error.message ?? "Unable to send reset email", status: 500 };
  }

  return {
    data: {
      message: "If an account exists for this email, a password reset link has been sent.",
      data,
    },
  };
};

/**
 * Admin hard-reset of a user's password.
 */
export const adminResetPasswordService = async (
  adminSupabase: SupabaseClient,
  userId: string,
  newPassword: string,
): Promise<ServiceResult<{ message: string; userId?: string }>> => {
  const { data, error } = await adminSupabase.auth.admin.updateUserById(userId, {
    password: newPassword,
  });

  if (error) {
    console.error("Admin reset password error:", error);
    return { error: error.message ?? "Unable to reset password", status: 500 };
  }

  return {
    data: {
      message: "Password reset successfully.",
      userId: data.user?.id,
    },
  };
};