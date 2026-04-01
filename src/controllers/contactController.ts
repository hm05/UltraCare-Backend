import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES, validationError } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import { contactRequestSchema } from "../schemas/contact";
import { submitContactService } from "../services/contactService";

type AppContext = Context<AppBindings>;

export const submitContact = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = contactRequestSchema.safeParse(json);

    if (!parsed.success) {
      return validationError(c, parsed.error);
    }

    const result = await submitContactService(getSupabaseAdmin(c.env), c.env, parsed.data);
    if (result.error) return errorResponse(c, result.error, String(result.error), (result.status as any) ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(
      c,
      { requestId: result.data!.id },
      "Thank you for contacting us! We'll get back to you soon.",
      STATUS_CODES.CREATED,
    );
  } catch (err) {
    captureServiceError(err, "submitContact");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};