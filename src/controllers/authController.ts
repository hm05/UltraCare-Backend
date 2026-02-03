import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  loginSchema,
  registerSchema,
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
        phone,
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

