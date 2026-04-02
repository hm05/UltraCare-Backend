import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import { patientSearchQuerySchema } from "../schemas/case";
import { patientSearchService, patientChronologyService } from "../services/patientService";

type AppContext = Context<AppBindings>;

export const patientSearch = async (c: AppContext) => {
  try {
    const raw = c.req.query();
    const parsed = patientSearchQuerySchema.safeParse({
      q: raw.q || undefined,
      phone: raw.phone || undefined,
      caseNumber: raw.caseNumber || undefined,
    });

    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const user = c.get("user");

    const result = await patientSearchService(getSupabaseAdmin(c.env), user.id, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "patientSearch");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const patientChronology = async (c: AppContext) => {
  try {
    const patientId = c.req.param("patientId");
    if (!patientId) return errorResponse(c, "patientId is required", "patientId is required", STATUS_CODES.BAD_REQUEST);

    const user = c.get("user");

    const result = await patientChronologyService(getSupabaseAdmin(c.env), user.id, patientId);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "patientChronology");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};