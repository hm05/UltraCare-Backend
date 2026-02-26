import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { getSupabase, getSupabaseAdmin } from "../db";
import { uploadToOCI, ociConfigFromEnv } from "../utils/ociStorage";

const userRoutes = new Hono<AppBindings>();

userRoutes.get("/me", authMiddleware, async (c) => {
  const user = c.get("user");

  return c.json({
    id: user.id,
    email: user.email,
  });
});

userRoutes.get("/profile", authMiddleware, async (c) => {
  const { id } = c.get("user");
  const supabase = getSupabase(c.env);

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    return c.json({ error: "Profile not found" }, 404);
  }

  return c.json(data);
});

userRoutes.put("/profile", authMiddleware, async (c) => {
  const { id } = c.get("user");
  const json = await c.req.json().catch(() => ({}));
  const adminSupabase = getSupabaseAdmin(c.env);

  const updates: Record<string, any> = {};
  if (json.firstName !== undefined) updates.first_name = json.firstName;
  if (json.lastName !== undefined) updates.last_name = json.lastName;
  if (json.phone !== undefined) updates.phone = json.phone;

  if (Object.keys(updates).length === 0) {
    return c.json({ error: "No fields to update" }, 400);
  }

  const { data, error } = await adminSupabase
    .from("profiles")
    .update(updates)
    .eq("id", id)
    .select("id, first_name, last_name, phone, email, role, organization_id, profile_picture_url")
    .single();

  if (error) {
    return c.json({ error: error.message }, 500);
  }

  return c.json({ message: "Profile updated", profile: data });
});

userRoutes.post("/profile/picture", authMiddleware, async (c) => {
  try {
    const { id } = c.get("user");
    const body = await c.req.parseBody();
    const file = body["file"];

    if (!file || typeof file === "string") {
      return c.json({ error: "No file provided" }, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = file.name.split(".").pop() || "png";
    const objectName = `profile-pictures/${id}.${ext}`;
    const contentType = file.type || "image/png";

    const config = ociConfigFromEnv(c.env as unknown as Record<string, string>);
    const url = await uploadToOCI(config, objectName, buffer, contentType);

    // Update profile with the new picture URL
    const adminSupabase = getSupabaseAdmin(c.env);
    await adminSupabase
      .from("profiles")
      .update({ profile_picture_url: url })
      .eq("id", id);

    return c.json({ message: "Profile picture updated", url });
  } catch (err) {
    console.error("Profile picture upload error:", err);
    return c.json({ error: "Failed to upload profile picture" }, 500);
  }
});

export default userRoutes;
