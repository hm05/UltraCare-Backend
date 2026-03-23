import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  loginSchema,
  registerSchema,
  staffLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../schemas/auth";
import {
  loginDoctorService,
  registerDoctorService,
  loginStaffService,
  forgotPasswordService,
  adminResetPasswordService,
} from "../services/authService";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  return c.json({ error: "Validation failed", details: error.flatten().fieldErrors }, 400);
}

export const loginHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const { email, password } = parsed.data;
    const result = await loginDoctorService(getSupabase(c.env), email, password);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("Login handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const registerHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = registerSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const result = await registerDoctorService(getSupabase(c.env), getSupabaseAdmin(c.env), parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, 201);
  } catch (err) {
    console.error("Register handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const staffLoginHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = staffLoginSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const { username, password } = parsed.data;
    const result = await loginStaffService(getSupabase(c.env), getSupabaseAdmin(c.env), username, password);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("staffLogin handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const staffForgotPasswordHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = forgotPasswordSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const result = await forgotPasswordService(getSupabase(c.env), parsed.data.email);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, 200);
  } catch (err) {
    console.error("Forgot password handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const adminResetPasswordHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = resetPasswordSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const { userId, newPassword } = parsed.data;
    const result = await adminResetPasswordService(getSupabaseAdmin(c.env), userId, newPassword);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, 200);
  } catch (err) {
    console.error("Admin reset password handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};