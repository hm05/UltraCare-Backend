import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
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
  logoutService,
} from "../services/authService";

type AppContext = Context<AppBindings>;

export const login = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const { email, password } = parsed.data;
    const result = await loginDoctorService(getSupabase(c.env), email, password);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "login");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const register = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = registerSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const result = await registerDoctorService(getSupabase(c.env), getSupabaseAdmin(c.env), parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Resource created successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "register");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const staffLogin = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = staffLoginSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const { username, password } = parsed.data;
    const result = await loginStaffService(getSupabase(c.env), getSupabaseAdmin(c.env), username, password);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "staffLogin");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const staffForgotPassword = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = forgotPasswordSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const result = await forgotPasswordService(getSupabase(c.env), parsed.data.email);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "staffForgotPassword");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const adminResetPassword = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = resetPasswordSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const { userId, newPassword } = parsed.data;
    const callerUserId = c.get("user").id;
    const result = await adminResetPasswordService(
      getSupabaseAdmin(c.env),
      getSupabase(c.env),
      callerUserId,
      userId,
      newPassword,
    );
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "adminResetPassword");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const logout = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const { data: profile } = await getSupabase(c.env)
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    const result = await logoutService(
      getSupabaseAdmin(c.env),
      getSupabase(c.env),
      user.id,
      profile?.organization_id ?? null,
    );
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "logout");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};