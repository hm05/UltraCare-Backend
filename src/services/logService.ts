import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { users, activityLogs, cases, staff } from "../db/schema";
import { eq, sql, or } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const getOrganizationLogsService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profile?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const logsData = await db.query.activityLogs.findMany({
      where: eq(activityLogs.organizationId, profile.organizationId),
      orderBy: [sql`${activityLogs.createdAt} DESC`],
      with: {
        user: {
          columns: { username: true, role: true }
        }
      }
    });

    // Fetch case-related data for logs where entity_type is 'case'
    const caseIds = logsData
      .filter((l: any) => l.entityType === 'case' && l.entityId)
      .map((l: any) => l.entityId);

    const caseDataMap = new Map();
    if (caseIds.length > 0) {
      const casesData = await db.query.cases.findMany({
        where: or(...caseIds.map((id) => eq(cases.id, id as string))),
        with: {
          attendingStaff: {
            columns: { firstName: true, lastName: true }
          },
          createdByUser: {
            columns: { username: true, role: true }
          }
        }
      });
      casesData.forEach((c: any) => {
        caseDataMap.set(c.id, c);
      });
    }

    const mapped = logsData.map((l: any) => {
      const caseData = l.entityType === 'case' ? caseDataMap.get(l.entityId) : null;
      return {
        ...l,
        user_id: l.userId,
        organization_id: l.organizationId,
        entity_type: l.entityType,
        entity_id: l.entityId,
        created_at: l.createdAt,
        user: {
          username: l.user?.username,
          role: l.user?.role
        },
        attending_staff: caseData?.attendingStaff ? {
          first_name: caseData.attendingStaff.firstName,
          last_name: caseData.attendingStaff.lastName
        } : null,
        case_creator: caseData?.createdByUser ? {
          username: caseData.createdByUser.username,
          role: caseData.createdByUser.role
        } : null
      };
    });

    return { data: { logs: mapped } };
  } catch (err) {
    captureServiceError(err, "getOrganizationLogsService");
    return { error: "An unexpected error occurred while fetching logs", status: 500 };
  }
};