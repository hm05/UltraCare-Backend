import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import {
  createReferralDoctorSchema,
  dateRangeQuerySchema,
} from "../schemas/referral";
import {
  registerReferralDoctorService,
  listReferralDoctorsService,
  getReferralReportService,
  exportReferralDoctorPDFService,
  exportReferralDashboardService,
  deleteReferralDoctorService,
} from "../services/referralService";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  return c.json({ error: "Validation failed", details: error.flatten().fieldErrors }, 400);
}

export const registerReferralDoctor = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createReferralDoctorSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const user = c.get("user");

    const result = await registerReferralDoctorService(getSupabaseAdmin(c.env), user.id, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data, (result.status ?? 200) as ContentfulStatusCode);
  } catch (err) {
    console.error("registerReferralDoctor handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const listReferralDoctors = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await listReferralDoctorsService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("listReferralDoctors handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const getReferralReport = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    const query    = c.req.query();
    const parsed   = dateRangeQuerySchema.safeParse({ startDate: query.startDate, endDate: query.endDate });
    if (!parsed.success) return validationErrorResponse(c, parsed.error);

    const user = c.get("user");

    const result = await getReferralReportService(
      getSupabaseAdmin(c.env),
      user.id,
      doctorId,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getReferralReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportReferralDoctorPDF = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    const query    = c.req.query();
    const user     = c.get("user");

    const result = await exportReferralDoctorPDFService(
      getSupabaseAdmin(c.env),
      user.id,
      doctorId,
      query.startDate,
      query.endDate,
    );
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.html, {
      status: 200,
      headers: {
        "Content-Type":        "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportReferralDoctorPDF handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const exportReferralDashboard = async (c: AppContext) => {
  try {
    const query  = c.req.query();
    const format = query.format || "pdf";
    const user   = c.get("user");

    const result = await exportReferralDashboardService(
      getSupabaseAdmin(c.env),
      user.id,
      format,
      query.startDate,
      query.endDate,
    );
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type":        result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    console.error("exportReferralDashboard handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const deleteReferralDoctor = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    if (!doctorId) return c.json({ error: "doctorId is required" }, 400);

    const result = await deleteReferralDoctorService(getSupabaseAdmin(c.env), doctorId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("deleteReferralDoctor handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};