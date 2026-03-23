import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { organizationPricingSchema, createStaffSchema, organizationSetupSchema } from "../schemas/organization";
import {
  organizationSetupService,
  getOrganizationInfoService,
  updateOrganizationInfoService,
  getPricingService,
  updatePricingService,
  getOrganizationDashboardService,
  getReportTemplatesService,
  upsertReportTemplateService,
  listStaffService,
  createStaffService,
  deleteStaffService,
} from "../services/organizationService";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  return c.json({ error: "Validation failed", details: error.flatten().fieldErrors }, 400);
}

export const organizationSetupHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationSetupSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const user = c.get("user");

    const result = await organizationSetupService(getSupabaseAdmin(c.env), user.id, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json({ message: "Organization setup complete", ...result.data }, 201);
  } catch (err) {
    console.error("Organization setup handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getOrganizationInfoHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getOrganizationInfoService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getOrganizationInfo error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updateOrganizationInfoHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const user = c.get("user");

    const result = await updateOrganizationInfoService(getSupabaseAdmin(c.env), user.id, json);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updateOrganizationInfo error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getPricingHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getPricingService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getPricing error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const updatePricingHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationPricingSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const user = c.get("user");

    const result = await updatePricingService(getSupabaseAdmin(c.env), user.id, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("updatePricing error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getOrganizationDashboardHandler = async (c: AppContext) => {
  try {
    const query   = c.req.query();
    const period  = query.period ?? "daily";
    const dateStr = query.date   ?? new Date().toLocaleDateString("en-CA");
    const user    = c.get("user");

    const result = await getOrganizationDashboardService(getSupabaseAdmin(c.env), user.id, period, dateStr);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getOrganizationDashboard error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getReportTemplatesHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getReportTemplatesService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getReportTemplates error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const upsertReportTemplateHandler = async (c: AppContext) => {
  try {
    const reportType = c.req.param("reportType");
    if (!reportType) return c.json({ error: "reportType is required" }, 400);

    const json = await c.req.json().catch(() => ({}));
    if (!json.templateContent) return c.json({ error: "templateContent is required" }, 400);

    const user = c.get("user");

    const result = await upsertReportTemplateService(getSupabaseAdmin(c.env), user.id, reportType, json.templateContent);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("upsertReportTemplate error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const listStaffHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await listStaffService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("listStaff error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createStaffHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createStaffSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const user = c.get("user");

    const result = await createStaffService(getSupabaseAdmin(c.env), user.id, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, 201);
  } catch (err) {
    console.error("createStaff handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteStaffHandler = async (c: AppContext) => {
  try {
    const staffId = c.req.param("staffId");
    if (!staffId) return c.json({ error: "staffId is required" }, 400);

    const user = c.get("user");

    const result = await deleteStaffService(getSupabaseAdmin(c.env), user.id, staffId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("deleteStaff error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};