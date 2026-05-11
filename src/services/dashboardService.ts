import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { users, cases as casesSchema, visits as visitsSchema } from "../db/schema";
import { eq, and, gte, lte, sql } from "drizzle-orm";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns Date objects for the start and end of today in IST (UTC+5:30).
 */
function getTodayRange(): { startOfDay: Date; endOfDay: Date; dateStr: string } {
  // Get current IST date string (YYYY-MM-DD)
  const now = new Date();
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const dateStr = istNow.toISOString().split("T")[0]; // e.g. "2026-04-29"

  // Build day boundaries in IST
  const startOfDay = new Date(`${dateStr}T00:00:00.000+05:30`);
  const endOfDay   = new Date(`${dateStr}T23:59:59.999+05:30`);

  return { startOfDay, endOfDay, dateStr };
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const getDoctorDashboardService = async (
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
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { startOfDay, endOfDay, dateStr } = getTodayRange();

    const casesData = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.organizationId, profile.organizationId),
        gte(casesSchema.createdAt, startOfDay),
        lte(casesSchema.createdAt, endOfDay)
      ),
      with: {
        patient: {
          columns: { id: true, name: true, sex: true, ageYears: true, ageMonths: true, phone: true }
        }
      },
      orderBy: [sql`${casesSchema.createdAt} DESC`]
    });

    // Get visits for the same date range (join case to get serviceType)
    const visitsData = await db.query.visits.findMany({
      where: and(
        eq(visitsSchema.organizationId, profile.organizationId),
        gte(visitsSchema.visitDate, startOfDay),
        lte(visitsSchema.visitDate, endOfDay)
      ),
      with: {
        case: { columns: { serviceType: true } }
      }
    });

    const serviceCollection: Record<string, { count: number; amount: number }> = {};
    let totalCollection = 0;

    casesData.forEach((caseItem: any) => {
      const serviceType = caseItem.serviceType;
      const amount = Number(caseItem.amount) || 0;

      if (!serviceCollection[serviceType]) {
        serviceCollection[serviceType] = { count: 0, amount: 0 };
      }

      serviceCollection[serviceType].count += 1;
      serviceCollection[serviceType].amount += amount;
      totalCollection += amount;
    });

    // Add visit amounts under the parent case's service type
    visitsData.forEach((visit: any) => {
      const amount = Number(visit.amount) || 0;
      const serviceType = visit.case?.serviceType || "Other";

      totalCollection += amount;

      if (!serviceCollection[serviceType]) {
        serviceCollection[serviceType] = { count: 0, amount: 0 };
      }
      serviceCollection[serviceType].count += 1;
      serviceCollection[serviceType].amount += amount;
    });

    const collectionByService = Object.entries(serviceCollection).map(
      ([serviceType, data]) => ({ serviceType, count: data.count, amount: data.amount }),
    );

    const caseOverview = casesData.map((caseItem: any) => ({
      caseNumber:       caseItem.id,
      patientName:      caseItem.patient?.name || "Unknown",
      patientAgeYears:  caseItem.patient?.ageYears,
      patientAgeMonths: caseItem.patient?.ageMonths,
      patientPhone:     caseItem.patient?.phone,
      serviceType:      caseItem.serviceType,
      amount:           Number(caseItem.amount),
      paymentMode:      caseItem.paymentMode,
      createdAt:        caseItem.createdAt,
    }));

    return {
      data: {
        date: dateStr,
        totalCollection,
        collectionByService,
        totalCases: casesData.length,
        caseOverview,
      },
    };
  } catch (err) {
    captureServiceError(err, "getDoctorDashboardService");
    return { error: "An unexpected error occurred while fetching dashboard data", status: 500 };
  }
};

export const getStaffDashboardService = async (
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
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { startOfDay, endOfDay, dateStr } = getTodayRange();

    const casesData = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.organizationId, profile.organizationId),
        gte(casesSchema.createdAt, startOfDay),
        lte(casesSchema.createdAt, endOfDay)
      ),
      columns: { id: true, serviceType: true, amount: true, paymentMode: true, createdAt: true }
    });

    // Get visits for the same date range
    const visitsData = await db.query.visits.findMany({
      where: and(
        eq(visitsSchema.organizationId, profile.organizationId),
        gte(visitsSchema.visitDate, startOfDay),
        lte(visitsSchema.visitDate, endOfDay)
      )
    });

    let totalCollection = 0;
    const paymentModeBreakdown: Record<string, { count: number; amount: number }> = {};

    casesData.forEach((caseItem: any) => {
      const amount      = Number(caseItem.amount) || 0;
      const paymentMode = caseItem.paymentMode || "unknown";

      totalCollection += amount;

      if (!paymentModeBreakdown[paymentMode]) {
        paymentModeBreakdown[paymentMode] = { count: 0, amount: 0 };
      }

      paymentModeBreakdown[paymentMode].count += 1;
      paymentModeBreakdown[paymentMode].amount += amount;
    });

    // Add visit amounts to collection and payment mode breakdown
    visitsData.forEach((visit: any) => {
      const amount = Number(visit.amount) || 0;
      const paymentMode = visit.paymentMode || "unknown";

      totalCollection += amount;

      if (!paymentModeBreakdown[paymentMode]) {
        paymentModeBreakdown[paymentMode] = { count: 0, amount: 0 };
      }

      paymentModeBreakdown[paymentMode].count += 1;
      paymentModeBreakdown[paymentMode].amount += amount;
    });

    const paymentModeData = Object.entries(paymentModeBreakdown).map(
      ([paymentMode, data]) => ({ paymentMode, count: data.count, amount: data.amount }),
    );

    return {
      data: {
        date: dateStr,
        totalCollection,
        totalCases:           casesData.length,
        paymentModeBreakdown: paymentModeData,
      },
    };
  } catch (err) {
    captureServiceError(err, "getStaffDashboardService");
    return { error: "An unexpected error occurred while fetching dashboard data", status: 500 };
  }
};