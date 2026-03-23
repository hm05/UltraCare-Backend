import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import {
  getProfileService,
  updateProfileService,
  uploadProfilePictureService,
} from "../services/userService";

type AppContext = Context<AppBindings>;

export const getProfileHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getProfileService(getSupabase(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("getProfile handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const createProfileHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const json = await c.req.json().catch(() => ({}));

    const result = await updateProfileService(getSupabaseAdmin(c.env), user.id, json);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("createProfile handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const profilePictureHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");
    const body = await c.req.parseBody();
    const file = body["file"];

    if (!file || typeof file === "string") {
      return c.json({ error: "No file provided" }, 400);
    }

    const result = await uploadProfilePictureService(getSupabaseAdmin(c.env), c.env, user.id, file as File);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("Profile picture upload error:", err);
    return c.json({ error: "Failed to upload profile picture" }, 500);
  }
};