import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import { organizationPricingSchema, createUserSchema, organizationSetupSchema } from "../schemas/organization";
import {
  organizationSetupService,
  getOrganizationInfoService,
  updateOrganizationInfoService,
  getPricingService,
  updatePricingService,
  getOrganizationDashboardService,
  getReportTemplatesService,
  upsertReportTemplateService,
  listUserService,
  createUserService,
  deleteUserService,
} from "../services/organizationService";

type AppContext = Context<AppBindings>;

export const organizationSetup = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationSetupSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const user = c.get("user");

    const result = await organizationSetupService(c.env, user.id, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Organization setup complete", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "organizationSetup");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getOrganizationInfo = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getOrganizationInfoService(c.env, user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getOrganizationInfo");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateOrganizationInfo = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const user = c.get("user");

    const result = await updateOrganizationInfoService(c.env, user.id, json);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateOrganizationInfo");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getPricing = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getPricingService(c.env, user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getPricing");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updatePricing = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationPricingSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const user = c.get("user");

    const result = await updatePricingService(c.env, user.id, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updatePricing");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getOrganizationDashboard = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const period = query.period ?? "daily";
    const dateStr = query.date ?? new Date().toLocaleDateString("en-CA");
    const user = c.get("user");

    const result = await getOrganizationDashboardService(c.env, user.id, period, dateStr);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getOrganizationDashboard");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getReportTemplates = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getReportTemplatesService(c.env, user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getReportTemplates");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const upsertReportTemplate = async (c: AppContext) => {
  try {
    const reportType = c.req.param("reportType");
    if (!reportType) return errorResponse(c, "reportType is required", "reportType is required", STATUS_CODES.BAD_REQUEST);

    const json = await c.req.json().catch(() => ({}));
    if (!json.templateContent) return errorResponse(c, "templateContent is required", "templateContent is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await upsertReportTemplateService(c.env, user.id, reportType, json.templateContent);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "upsertReportTemplate");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const listUsers = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await listUserService(c.env, user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "listUsers");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createUser = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createUserSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const user = c.get("user");

    const result = await createUserService(c.env, user.id, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Resource created successfully", STATUS_CODES.CREATED);
  } catch (err) {
    captureServiceError(err, "createUser");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteUser = async (c: AppContext) => {
  try {
    const userId = c.req.param("userId");
    if (!userId) return errorResponse(c, "userId is required", "userId is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await deleteUserService(c.env, user.id, userId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteUser");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};