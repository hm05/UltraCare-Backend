import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import { successResponse, errorResponse, STATUS_CODES } from "../utils/response";
import { captureServiceError } from "../utils/sentry";
import {
  getProfileService,
  updateProfileService,
  uploadProfilePictureService,
} from "../services/userService";

type AppContext = Context<AppBindings>;

export const getProfile = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getProfileService(getSupabase(c.env), user.id);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "getProfile");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const createProfile = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const json = await c.req.json().catch(() => ({}));

    const result = await updateProfileService(getSupabaseAdmin(c.env), user.id, json);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "createProfile");
    return errorResponse(c, err, "Internal Server Error", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};

export const profilePicture = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const body = await c.req.parseBody();
    const file = body["file"];

    if (!file || typeof file === "string") {
      return errorResponse(c, "No file provided", "No file provided", STATUS_CODES.BAD_REQUEST);
    }

    const result = await uploadProfilePictureService(getSupabaseAdmin(c.env), c.env, user.id, file as File);
    if (result.error) return errorResponse(c, result.error, String(result.error), result.status ?? STATUS_CODES.INTERNAL_SERVER_ERROR);

    return successResponse(c, result.data, "Success", STATUS_CODES.OK);
  } catch (err) {
    captureServiceError(err, "profilePicture");
    return errorResponse(c, "Failed to upload profile picture", "Failed to upload profile picture", STATUS_CODES.INTERNAL_SERVER_ERROR);
  }
};