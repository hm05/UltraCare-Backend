import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";

type AppContext = Context<AppBindings>;

/**
 * Get doctor's dashboard with today's collection and case overview
 */
export const getDoctorDashboard = async (c: AppContext) => {
    try {
        const supabase = getSupabase(c.env);
        const user = c.get("user");

        // Get user's organization
        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json(
                { error: "Unable to resolve organization" },
                500,
            );
        }

        // Get today's date range
        const today = new Date();
        const startOfDay = new Date(today.setHours(0, 0, 0, 0)).toISOString();
        const endOfDay = new Date(today.setHours(23, 59, 59, 999)).toISOString();

        // Fetch today's cases with patient details
        const { data: cases, error: casesError } = await supabase
            .from("cases")
            .select(
                `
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
      `,
            )
            .eq("organization_id", profile.organization_id)
            .gte("created_at", startOfDay)
            .lte("created_at", endOfDay)
            .order("created_at", { ascending: false });

        if (casesError) {
            console.error("getDoctorDashboard: cases query error", casesError);
            return c.json(
                { error: "Unable to fetch dashboard data" },
                500,
            );
        }

        // Calculate collection by service type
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

        // Format service collection for response
        const collectionByService = Object.entries(serviceCollection).map(
            ([serviceType, data]) => ({
                serviceType,
                count: data.count,
                amount: data.amount,
            }),
        );

        // Format case overview (already sorted by created_at descending)
        const caseOverview = (cases || []).map((caseItem) => {
            const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
            return {
                caseNumber: caseItem.id,
                patientName: patientData?.name || "Unknown",
                patientAgeYears: patientData?.age_years,
                patientAgeMonths: patientData?.age_months,
                patientPhone: patientData?.phone,
                serviceType: caseItem.service_type,
                amount: caseItem.amount,
                paymentMode: caseItem.payment_mode,
                createdAt: caseItem.created_at,
            };
        });

        return c.json({
            date: today.toISOString().split("T")[0],
            totalCollection,
            collectionByService,
            totalCases: cases?.length || 0,
            caseOverview,
        });
    } catch (err) {
        console.error("getDoctorDashboard handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Get staff dashboard with today's metrics
 */
export const getStaffDashboard = async (c: AppContext) => {
    try {
        const supabase = getSupabase(c.env);
        const user = c.get("user");

        // Get user's organization
        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json(
                { error: "Unable to resolve organization" },
                500,
            );
        }

        // Get today's date range
        const today = new Date();
        const startOfDay = new Date(today.setHours(0, 0, 0, 0)).toISOString();
        const endOfDay = new Date(today.setHours(23, 59, 59, 999)).toISOString();

        // Fetch today's cases
        const { data: cases, error: casesError } = await supabase
            .from("cases")
            .select(
                `
        id,
        service_type,
        amount,
        payment_mode,
        created_at
      `,
            )
            .eq("organization_id", profile.organization_id)
            .gte("created_at", startOfDay)
            .lte("created_at", endOfDay);

        if (casesError) {
            console.error("getStaffDashboard: cases query error", casesError);
            return c.json(
                { error: "Unable to fetch dashboard data" },
                500,
            );
        }

        // Calculate metrics
        let totalCollection = 0;
        const paymentModeBreakdown: Record<string, { count: number; amount: number }> = {};

        (cases || []).forEach((caseItem) => {
            const amount = caseItem.amount || 0;
            const paymentMode = caseItem.payment_mode;

            totalCollection += amount;

            if (!paymentModeBreakdown[paymentMode]) {
                paymentModeBreakdown[paymentMode] = { count: 0, amount: 0 };
            }

            paymentModeBreakdown[paymentMode].count += 1;
            paymentModeBreakdown[paymentMode].amount += amount;
        });

        const paymentModeData = Object.entries(paymentModeBreakdown).map(
            ([paymentMode, data]) => ({
                paymentMode,
                count: data.count,
                amount: data.amount,
            }),
        );

        return c.json({
            date: today.toISOString().split("T")[0],
            totalCollection,
            totalCases: cases?.length || 0,
            paymentModeBreakdown: paymentModeData,
        });
    } catch (err) {
        console.error("getStaffDashboard handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};
