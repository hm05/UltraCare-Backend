import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const getOrganizationLogsService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data: logs, error: logsError } = await supabase
      .from("activity_logs")
      .select(`
        id,
        action,
        entity_type,
        entity_id,
        details,
        created_at,
        user:user_id (
          first_name,
          last_name,
          role
        )
      `)
      .eq("organization_id", profile.organization_id)
      .order("created_at", { ascending: false });

    if (logsError) {
      captureServiceError(logsError, "getOrganizationLogsService");
      return { error: "Failed to fetch logs", status: 500 };
    }

    return { data: { logs } };
  } catch (err) {
    captureServiceError(err, "getOrganizationLogsService");
    return { error: "An unexpected error occurred while fetching logs", status: 500 };
  }
};