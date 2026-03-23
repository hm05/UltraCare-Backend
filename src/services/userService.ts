import type { SupabaseClient } from "@supabase/supabase-js";
import { uploadToOCI, ociConfigFromEnv } from "../utils/ociStorage";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const getProfileService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error) {
    return { error: "Profile not found", status: 404 };
  }

  return { data };
};

export const updateProfileService = async (
  adminSupabase: SupabaseClient,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  const updates: Record<string, any> = {};
  if (body.firstName !== undefined) updates.first_name = body.firstName;
  if (body.lastName  !== undefined) updates.last_name  = body.lastName;
  if (body.phone     !== undefined) updates.phone      = body.phone;

  if (Object.keys(updates).length === 0) {
    return { error: "No fields to update", status: 400 };
  }

  const { data, error } = await adminSupabase
    .from("profiles")
    .update(updates)
    .eq("id", userId)
    .select("id, first_name, last_name, phone, email, role, organization_id, profile_picture_url")
    .single();

  if (error) {
    return { error: error.message, status: 500 };
  }

  return { data: { message: "Profile updated", profile: data } };
};

export const uploadProfilePictureService = async (
  adminSupabase: SupabaseClient,
  env: any,
  userId: string,
  file: File,
): Promise<ServiceResult<any>> => {
  const arrayBuffer = await file.arrayBuffer();
  const buffer      = new Uint8Array(arrayBuffer);
  const ext         = file.name.split(".").pop() || "png";
  const objectName  = `profile-pictures/${userId}.${ext}`;
  const contentType = file.type || "image/png";

  const config = ociConfigFromEnv(env as unknown as Record<string, string>);
  const url    = await uploadToOCI(config, objectName, buffer, contentType, env as unknown as Record<string, string>);

  await adminSupabase
    .from("profiles")
    .update({ profile_picture_url: url })
    .eq("id", userId);

  return { data: { message: "Profile picture updated", url } };
};