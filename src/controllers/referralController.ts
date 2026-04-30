import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import {
  createReferralDoctorSchema,
  dateRangeQuerySchema,
} from "../schemas/referral";
import {
  registerReferralDoctorService,
  listReferralDoctorsService,
  getReferralReportService,
  exportReferralDoctorPDFService,
  exportReferralDoctorExcelService,
  exportReferralDashboardService,
  deleteReferralDoctorService,
  updateReferralDoctorService,
} from "../services/referralService";

type AppContext = Context<AppBindings>;

export const registerReferralDoctor = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = createReferralDoctorSchema.safeParse(json);
    if (!parsed.success) return validationError(c, parsed.error);

    const user = c.get("user");

    const result = await registerReferralDoctorService(c.env, user.id, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", result.status ?? STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "registerReferralDoctor");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const listReferralDoctors = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await listReferralDoctorsService(c.env, user.id);
    if (result.error){
      return errorResponse(
        c, 
        result.error, 
        String(result.error), 
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR
      );
    }

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "listReferralDoctors");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const getReferralReport = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    if (!doctorId) return errorResponse(c, "doctorId is required", "doctorId is required", STATUS_CODES.BAD_REQUEST);

    const query = c.req.query();
    const parsed = dateRangeQuerySchema.safeParse({ startDate: query.startDate, endDate: query.endDate });
    if (!parsed.success) return validationError(c, parsed.error);

    const user = c.get("user");

    const result = await getReferralReportService(
      c.env,
      user.id,
      doctorId,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    if (result.error){
      return errorResponse(
        c, 
        result.error, 
        String(result.error), 
        result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);
    }
    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getReferralReport");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportReferralDoctorPDF = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    if (!doctorId) return errorResponse(c, "doctorId is required", "doctorId is required", STATUS_CODES.BAD_REQUEST);

    const query = c.req.query();
    const user = c.get("user");

    const result = await exportReferralDoctorPDFService(
      c.env,
      user.id,
      doctorId,
      query.startDate,
      query.endDate,
    );
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportReferralDoctorPDF");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportReferralDoctorExcel = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    if (!doctorId) return errorResponse(c, "doctorId is required", "doctorId is required", STATUS_CODES.BAD_REQUEST);

    const query = c.req.query();
    const user = c.get("user");

    const result = await exportReferralDoctorExcelService(
      c.env,
      user.id,
      doctorId,
      query.startDate,
      query.endDate,
    );
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportReferralDoctorExcel");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const exportReferralDashboard = async (c: AppContext) => {
  try {
    const query = c.req.query();
    const format = query.format || "pdf";
    const user = c.get("user");

    const result = await exportReferralDashboardService(
      c.env,
      user.id,
      format,
      query.startDate,
      query.endDate,
    );
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return new Response(result.data!.content, {
      status: 200,
      headers: {
        "Content-Type": result.data!.contentType,
        "Content-Disposition": `attachment; filename="${result.data!.filename}"`,
      },
    });
  } catch (err) {
    captureServiceError(err, "exportReferralDashboard");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const deleteReferralDoctor = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    if (!doctorId) return errorResponse(c, "doctorId is required", "doctorId is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");
    const result = await deleteReferralDoctorService(c.env, user.id, doctorId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "deleteReferralDoctor");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const updateReferralDoctor = async (c: AppContext) => {
  try {
    const doctorId = c.req.param("doctorId");
    if (!doctorId) return errorResponse(c, "doctorId is required", "doctorId is required", STATUS_CODES.BAD_REQUEST);

    const body = await c.req.json().catch(() => ({}));
    const user = c.get("user");

    const result = await updateReferralDoctorService(c.env, user.id, doctorId, body);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "updateReferralDoctor");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};