import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { profiles, activityLogs } from "../db/schema";
import { eq, sql } from "drizzle-orm";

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
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profile = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profile?.organizationId) {
        return { error: "Organization not found", status: 403 };
      }

      const logsData = await db.query.activityLogs.findMany({
        where: eq(activityLogs.organizationId, profile.organizationId),
        orderBy: [sql`${activityLogs.createdAt} DESC`],
        with: {
          profile: {
            columns: { firstName: true, lastName: true, role: true }
          }
        }
      });

      const mapped = logsData.map((l: any) => ({
        ...l,
        user_id: l.userId,
        organization_id: l.organizationId,
        entity_type: l.entityType,
        entity_id: l.entityId,
        created_at: l.createdAt,
        user: {
          first_name: l.profile?.firstName,
          last_name: l.profile?.lastName,
          role: l.profile?.role
        }
      }));

      return { data: { logs: mapped } };
    }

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