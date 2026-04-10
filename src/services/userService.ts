import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { uploadToOCI, ociConfigFromEnv } from "../utils/ociStorage";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { profiles, activityLogs } from "../db/schema";
import { eq } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const getProfileService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId)
      });
      if (!profile) return { error: "Profile not found", status: 404 };
      return { data: profile };
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) {
      return { error: "Profile not found", status: 404 };
    }

    return { data };
  } catch (err) {
    captureServiceError(err, "getProfileService");
    return { error: "An unexpected error occurred while fetching profile", status: 500 };
  }
};

export const updateProfileService = async (
  adminSupabase: SupabaseClient,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const env = (adminSupabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const updates: Record<string, any> = {};
      if (body.firstName !== undefined) updates.firstName = body.firstName;
      if (body.lastName  !== undefined) updates.lastName  = body.lastName;
      if (body.phone     !== undefined) updates.phone     = body.phone;

      if (Object.keys(updates).length === 0) {
        return { error: "No fields to update", status: 400 };
      }

      const [updatedProfile] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, userId))
        .returning({
          id: profiles.id,
          firstName: profiles.firstName,
          lastName: profiles.lastName,
          phone: profiles.phone,
          email: profiles.email,
          role: profiles.role,
          organizationId: profiles.organizationId,
          profilePictureUrl: profiles.profilePictureUrl
        });

      if (!updatedProfile) {
        return { error: "Profile update failed", status: 500 };
      }

      if (updatedProfile.organizationId) {
        await db.insert(activityLogs).values({
          organizationId: updatedProfile.organizationId,
          userId: userId,
          action: "updated_profile",
          details: { fields: Object.keys(updates) }
        });
      }

      return { data: { message: "Profile updated", profile: updatedProfile } };
    }

    const sbUpdates: Record<string, any> = {};
    if (body.firstName !== undefined) sbUpdates.first_name = body.firstName;
    if (body.lastName  !== undefined) sbUpdates.last_name  = body.lastName;
    if (body.phone     !== undefined) sbUpdates.phone      = body.phone;

    if (Object.keys(sbUpdates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const { data, error } = await adminSupabase
      .from("profiles")
      .update(sbUpdates)
      .eq("id", userId)
      .select("id, first_name, last_name, phone, email, role, organization_id, profile_picture_url")
      .single();

    if (error) {
      captureServiceError(error, "updateProfileService");
      return { error: error.message, status: 500 };
    }

    // Log activity
    const { data: profile } = await adminSupabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profile?.organization_id) {
      await adminSupabase.from("activity_logs").insert({
        organization_id: profile.organization_id,
        user_id: userId,
        action: "updated_profile",
        entity_type: "profile",
        entity_id: userId,
        details: { fields: Object.keys(sbUpdates) }
      });
    }

    return { data: { message: "Profile updated", profile: data } };
  } catch (err) {
    captureServiceError(err, "updateProfileService");
    return { error: "An unexpected error occurred while updating profile", status: 500 };
  }
};

export const uploadProfilePictureService = async (
  adminSupabase: SupabaseClient,
  env: any,
  userId: string,
  file: File,
): Promise<ServiceResult<any>> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer      = new Uint8Array(arrayBuffer);
    const ext         = file.name.split(".").pop() || "png";
    const objectName  = `profile-pictures/${userId}.${ext}`;
    const contentType = file.type || "image/png";

    const config = ociConfigFromEnv(env as unknown as Record<string, string>);
    const url    = await uploadToOCI(config, objectName, buffer, contentType, env as unknown as Record<string, string>);

    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const [updated] = await db.update(profiles).set({ profilePictureUrl: url }).where(eq(profiles.id, userId)).returning({ organizationId: profiles.organizationId });
      
      if (updated?.organizationId) {
        await db.insert(activityLogs).values({
          organizationId: updated.organizationId,
          userId: userId,
          action: "updated_profile_picture",
          details: { file_name: file.name, content_type: contentType }
        });
      }
      return { data: { message: "Profile picture updated", url } };
    }

    await adminSupabase
      .from("profiles")
      .update({ profile_picture_url: url })
      .eq("id", userId);

    // Log activity
    const { data: profile } = await adminSupabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profile?.organization_id) {
      await adminSupabase.from("activity_logs").insert({
        organization_id: profile.organization_id,
        user_id: userId,
        action: "updated_profile_picture",
        entity_type: "profile",
        entity_id: userId,
        details: { file_name: file.name, content_type: contentType }
      });
    }

    return { data: { message: "Profile picture updated", url } };
  } catch (err) {
    captureServiceError(err, "uploadProfilePictureService");
    return { error: "An unexpected error occurred while uploading profile picture", status: 500 };
  }
};