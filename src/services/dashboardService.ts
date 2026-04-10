import type { SupabaseClient } from "@supabase/supabase-js";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { profiles, cases as casesSchema } from "../db/schema";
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
 * Returns ISO strings for the start and end of today in UTC.
 */
function getTodayRange(): { startOfDay: string; endOfDay: string; dateStr: string } {
  const today = new Date();
  const startOfDay = new Date(today.setHours(0, 0, 0, 0)).toISOString();
  const endOfDay   = new Date(today.setHours(23, 59, 59, 999)).toISOString();
  const dateStr    = new Date().toISOString().split("T")[0];
  return { startOfDay, endOfDay, dateStr };
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const getDoctorDashboardService = async (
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
        return { error: "Unable to resolve organization", status: 500 };
      }

      const { startOfDay, endOfDay, dateStr } = getTodayRange();

      const casesData = await db.query.cases.findMany({
        where: and(
          eq(casesSchema.organizationId, profile.organizationId),
          gte(casesSchema.createdAt, new Date(startOfDay)),
          lte(casesSchema.createdAt, new Date(endOfDay))
        ),
        with: {
          patient: {
            columns: { id: true, name: true, sex: true, ageYears: true, ageMonths: true, phone: true }
          }
        },
        orderBy: [sql`${casesSchema.createdAt} DESC`]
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
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { startOfDay, endOfDay, dateStr } = getTodayRange();

    const { data: cases, error: casesError } = await supabase
      .from("cases")
      .select(`
        id,
        service_type,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id,
          name,
          sex,
          age_years,
          age_months,
          phone
        )
      `)
      .eq("organization_id", profile.organization_id)
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay)
      .order("created_at", { ascending: false });

    if (casesError) {
      captureServiceError(casesError, "getDoctorDashboardService");
      return { error: "Unable to fetch dashboard data", status: 500 };
    }

    const serviceCollection: Record<string, { count: number; amount: number }> = {};
    let totalCollection = 0;

    (cases || []).forEach((caseItem) => {
      const serviceType = caseItem.service_type;
      const amount = caseItem.amount || 0;

      if (!serviceCollection[serviceType]) {
        serviceCollection[serviceType] = { count: 0, amount: 0 };
      }

      serviceCollection[serviceType].count += 1;
      serviceCollection[serviceType].amount += amount;
      totalCollection += amount;
    });

    const collectionByService = Object.entries(serviceCollection).map(
      ([serviceType, data]) => ({ serviceType, count: data.count, amount: data.amount }),
    );

    const caseOverview = (cases || []).map((caseItem) => {
      const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
      return {
        caseNumber:       caseItem.id,
        patientName:      patientData?.name || "Unknown",
        patientAgeYears:  patientData?.age_years,
        patientAgeMonths: patientData?.age_months,
        patientPhone:     patientData?.phone,
        serviceType:      caseItem.service_type,
        amount:           caseItem.amount,
        paymentMode:      caseItem.payment_mode,
        createdAt:        caseItem.created_at,
      };
    });

    return {
      data: {
        date: dateStr,
        totalCollection,
        collectionByService,
        totalCases: cases?.length || 0,
        caseOverview,
      },
    };
  } catch (err) {
    captureServiceError(err, "getDoctorDashboardService");
    return { error: "An unexpected error occurred while fetching dashboard data", status: 500 };
  }
};

export const getStaffDashboardService = async (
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
        return { error: "Unable to resolve organization", status: 500 };
      }

      const { startOfDay, endOfDay, dateStr } = getTodayRange();

      const casesData = await db.query.cases.findMany({
        where: and(
          eq(casesSchema.organizationId, profile.organizationId),
          gte(casesSchema.createdAt, new Date(startOfDay)),
          lte(casesSchema.createdAt, new Date(endOfDay))
        ),
        columns: { id: true, serviceType: true, amount: true, paymentMode: true, createdAt: true }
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
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { startOfDay, endOfDay, dateStr } = getTodayRange();

    const { data: cases, error: casesError } = await supabase
      .from("cases")
      .select(`
        id,
        service_type,
        amount,
        payment_mode,
        created_at
      `)
      .eq("organization_id", profile.organization_id)
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay);

    if (casesError) {
      captureServiceError(casesError, "getStaffDashboardService");
      return { error: "Unable to fetch dashboard data", status: 500 };
    }

    let totalCollection = 0;
    const paymentModeBreakdown: Record<string, { count: number; amount: number }> = {};

    (cases || []).forEach((caseItem) => {
      const amount      = caseItem.amount || 0;
      const paymentMode = caseItem.payment_mode;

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
        totalCases:           cases?.length || 0,
        paymentModeBreakdown: paymentModeData,
      },
    };
  } catch (err) {
    captureServiceError(err, "getStaffDashboardService");
    return { error: "An unexpected error occurred while fetching dashboard data", status: 500 };
  }
};