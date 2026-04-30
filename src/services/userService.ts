import { captureServiceError } from "../utils/sentry";
import { uploadToB2, b2ConfigFromEnv } from "../utils/b2Storage";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { users, doctors, activityLogs } from "../db/schema";
import { eq } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const getProfileService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      with: { doctor: true }
    });
    
    if (!profile) return { error: "Profile not found", status: 404 };
    
    return { data: profile };
  } catch (err) {
    captureServiceError(err, "getProfileService");
    return { error: "An unexpected error occurred while fetching profile", status: 500 };
  }
};

export const updateProfileService = async (
  env: Env,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const updates: Record<string, any> = {};
    if (body.firstName !== undefined) updates.firstName = body.firstName;
    if (body.lastName  !== undefined) updates.lastName  = body.lastName;
    if (body.phone     !== undefined) updates.phone     = body.phone;

    if (Object.keys(updates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const [updatedDoctor] = await db
      .update(doctors)
      .set(updates)
      .where(eq(doctors.userId, userId))
      .returning();

    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!updatedDoctor) {
      return { error: "Profile update failed or user is not a doctor", status: 500 };
    }

    if (profileData?.organizationId) {
      await db.insert(activityLogs).values({
        organizationId: profileData.organizationId,
        userId: userId,
        action: "updated_profile",
        entityType: "organization",
        entityId: profileData.organizationId,
        details: { fields: Object.keys(updates) }
      });
    }

    return { data: { message: "Profile updated" } };
  } catch (err) {
    captureServiceError(err, "updateProfileService");
    return { error: "An unexpected error occurred while updating profile", status: 500 };
  }
};

export const uploadProfilePictureService = async (
  env: Env,
  userId: string,
  file: File,
): Promise<ServiceResult<any>> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer      = new Uint8Array(arrayBuffer);
    const ext         = file.name.split(".").pop() || "png";
    const objectName  = `profile-pictures/${userId}.${ext}`;
    const contentType = file.type || "image/png";

    const config = b2ConfigFromEnv(env as unknown as Record<string, string>);
    const url    = await uploadToB2(config, objectName, buffer, contentType, env as unknown as Record<string, string>);

    const db = getDrizzle(env);
    const [updated] = await db.update(doctors).set({ profilePictureUrl: url }).where(eq(doctors.userId, userId)).returning();
    
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (profileData?.organizationId) {
      await db.insert(activityLogs).values({
        organizationId: profileData.organizationId,
        userId: userId,
        action: "updated_profile_picture",
        entityType: "organization",
        entityId: profileData.organizationId,
        details: { file_name: file.name, content_type: contentType }
      });
    }
    return { data: { message: "Profile picture updated", url } };
  } catch (err) {
    captureServiceError(err, "uploadProfilePictureService");
    return { error: "An unexpected error occurred while uploading profile picture", status: 500 };
  }
};
