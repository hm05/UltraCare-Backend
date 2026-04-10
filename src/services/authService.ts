import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import type { RegisterInput } from "../schemas/auth";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { profiles, activityLogs } from "../db/schema";
import { eq, and } from "drizzle-orm";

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
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      const msg = error.message || "";
      if (msg.toLowerCase().includes("email not confirmed")) {
        return { error: "Please verify your email before login", status: 401 };
      }
      return { error: msg || "Invalid email or password", status: 401 };
    }

    let profile: any = null;
    const env = (supabase as any).env;

    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, data.user.id),
        columns: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
          organizationId: true
        }
      });
    } else {
      const { data: sbProfile } = await supabase
        .from("profiles")
        .select("id, first_name, last_name, role, organization_id")
        .eq("id", data.user.id)
        .single();
      
      if (sbProfile) {
        profile = {
          id: sbProfile.id,
          firstName: sbProfile.first_name,
          lastName: sbProfile.last_name,
          role: sbProfile.role,
          organizationId: sbProfile.organization_id
        };
      }
    }

    return {
      data: {
        accessToken: data.session.access_token,
        expiresIn: data.session.expires_in,
        user: {
          id: data.user.id,
          email: data.user.email,
          role: profile?.role ?? "doctor",
          firstName: profile?.firstName ?? undefined,
          lastName: profile?.lastName ?? undefined,
          organizationId: profile?.organizationId,
        },
        organizationSetupRequired: !profile?.organizationId,
      },
    };
  } catch (err) {
    captureServiceError(err, "loginDoctorService");
    return { error: "An unexpected error occurred during login", status: 500 };
  }
};

/**
 * Doctor registration.
 */
export const registerDoctorService = async (
  supabase: SupabaseClient,
  adminSupabase: SupabaseClient,
  input: RegisterInput,
): Promise<ServiceResult<{ message: string; userId: string }>> => {
  try {
    const { email, password, firstName, lastName, phone } = input;

    const { data, error } = await supabase.auth.signUp({ email, password });

    if (error || !data.user) {
      return { error: error?.message ?? "Signup failed", status: 500 };
    }

    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      try {
        await db.insert(profiles).values({
          id: data.user.id,
          email,
          firstName,
          lastName,
          phone: phone ?? null,
          role: "doctor",
          organizationId: null,
        });
      } catch (profileError: any) {
        captureServiceError(profileError, "registerDoctorService", { step: "profileInsert" });
        await adminSupabase.auth.admin.deleteUser(data.user.id);
        return { error: profileError.message ?? "Profile setup failed", status: 500 };
      }
    } else {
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
        captureServiceError(profileError, "registerDoctorService", { step: "sbProfileInsert" });
        await adminSupabase.auth.admin.deleteUser(data.user.id);
        return { error: profileError.message ?? "Profile setup failed", status: 500 };
      }
    }

    return {
      data: {
        message: "Registration successful. Please verify your email and then set up your organization.",
        userId: data.user.id,
      },
    };
  } catch (err) {
    captureServiceError(err, "registerDoctorService");
    return { error: "An unexpected error occurred during registration", status: 500 };
  }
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
  try {
    let dbProfiles: any[] = [];
    const env = (supabase as any).env;

    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const results = await db.query.profiles.findMany({
        where: and(eq(profiles.username, username), eq(profiles.role, "staff")),
        columns: {
          id: true,
          email: true,
          role: true,
          organizationId: true,
          firstName: true,
          lastName: true,
          changePasswordOnLogin: true
        }
      });
      dbProfiles = results || [];
    } else {
      const { data: sbProfiles } = await supabase
        .from("profiles")
        .select("id, email, role, organization_id, first_name, last_name, change_password_on_login")
        .eq("username", username)
        .eq("role", "staff");
      
      dbProfiles = (sbProfiles || []).map(p => ({
        id: p.id,
        email: p.email,
        role: p.role,
        organizationId: p.organization_id,
        firstName: p.first_name,
        lastName: p.last_name,
        changePasswordOnLogin: p.change_password_on_login
      }));
    }

    if (!dbProfiles?.length) {
      return { error: "Invalid username or password", status: 401 };
    }

    for (const profile of dbProfiles) {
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
              role: profile.role ?? "staff",
              firstName: profile.firstName ?? undefined,
              lastName: profile.lastName ?? undefined,
              organizationId: profile.organizationId,
            },
            changePasswordRequired: profile.changePasswordOnLogin ?? false,
          },
        };
      }
    }

    return { error: "Invalid username or password", status: 401 };
  } catch (err) {
    captureServiceError(err, "loginStaffService");
    return { error: "An unexpected error occurred during login", status: 500 };
  }
};

/**
 * Send a password reset email.
 */
export const forgotPasswordService = async (
  supabase: SupabaseClient,
  email: string,
): Promise<ServiceResult<{ message: string; data?: any }>> => {
  try {
    const { data, error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      captureServiceError(error, "forgotPasswordService");
      return { error: error.message ?? "Unable to send reset email", status: 500 };
    }

    return {
      data: {
        message: "If an account exists for this email, a password reset link has been sent.",
        data,
      },
    };
  } catch (err) {
    captureServiceError(err, "forgotPasswordService");
    return { error: "An unexpected error occurred while sending reset email", status: 500 };
  }
};

/**
 * Admin hard-reset of a user's password.
 */
export const adminResetPasswordService = async (
  adminSupabase: SupabaseClient,
  supabase: SupabaseClient,
  callerUserId: string,
  userId: string,
  newPassword: string,
): Promise<ServiceResult<{ message: string; userId?: string }>> => {
  try {
    const env = (adminSupabase as any).env;
    let callerProfile: any = null;
    let targetProfile: any = null;

    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      callerProfile = await db.query.profiles.findFirst({
        where: eq(profiles.id, callerUserId),
        columns: { organizationId: true }
      });
      targetProfile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });
    } else {
      const { data: cLog } = await adminSupabase.from("profiles").select("organization_id").eq("id", callerUserId).single();
      const { data: tLog } = await adminSupabase.from("profiles").select("organization_id").eq("id", userId).single();
      callerProfile = { organizationId: cLog?.organization_id };
      targetProfile = { organizationId: tLog?.organization_id };
    }

    if (callerProfile?.organizationId !== targetProfile?.organizationId) {
      captureServiceError(
        new Error("Cross-org password reset attempt"),
        "adminResetPasswordService",
        { issue: "cross_org_attempt" }
      );
      return { error: "Forbidden", status: 403 };
    }

    const { data, error } = await adminSupabase.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      captureServiceError(error, "adminResetPasswordService");
      return { error: error.message ?? "Unable to reset password", status: 500 };
    }

    return {
      data: {
        message: "Password reset successfully.",
        userId: data.user?.id,
      },
    };
  } catch (err) {
    captureServiceError(err, "adminResetPasswordService");
    return { error: "An unexpected error occurred while resetting password", status: 500 };
  }
};

/**
 * User logout - server-side session invalidation and activity logging.
 */
export const logoutService = async (
  adminSupabase: SupabaseClient,
  supabase: SupabaseClient,
  userId: string,
  organizationId: string | null,
): Promise<ServiceResult<{ message: string }>> => {
  try {
    // Invalidate the session server-side
    const { error } = await adminSupabase.auth.admin.signOut(userId);

    if (error) {
      captureServiceError(error, "logoutService");
      return { error: error.message ?? "Unable to logout", status: 500 };
    }

    // Log the logout activity for audit trail
    if (organizationId) {
      const env = (adminSupabase as any).env;
      if (isDrizzleEnabled(env)) {
        const db = getDrizzle(env);
        await db.insert(activityLogs).values({
          organizationId,
          userId,
          action: "logged_out",
          details: { timestamp: new Date().toISOString() },
        });
      } else {
        await adminSupabase.from("activity_logs").insert({
          organization_id: organizationId,
          user_id: userId,
          action: "logged_out",
          details: { timestamp: new Date().toISOString() },
        });
      }
    }

    return {
      data: {
        message: "Logged out successfully",
      },
    };
  } catch (err) {
    captureServiceError(err, "logoutService");
    return { error: "An unexpected error occurred during logout", status: 500 };
  }
};