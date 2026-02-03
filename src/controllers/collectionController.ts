import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import { dateRangeQuerySchema, modifiedCollectionExportSchema } from "../schemas/referral";
import { getCurrentFinancialYear } from "../utils/financialYear";
import { generateHtml } from "../utils/pdfExport";
import { generateCollectionExcel } from "../utils/excelExport";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
    const errors = error.flatten().fieldErrors;
    return c.json(
        {
            error: "Validation failed",
            details: errors,
        },
        400,
    );
}

/**
 * Helper to fetch collection data for a date range
 */
async function fetchCollectionData(
    supabase: any,
    organizationId: string,
    startDate: string,
    endDate: string,
) {
    const { data: cases, error } = await supabase
        .from("cases")
        .select(
            `
      id,
      service_type,
      amount,
      payment_mode,
      created_at,
      patient:patients (
        name
      )
    `,
        )
        .eq("organization_id", organizationId)
        .gte("created_at", `${startDate}T00:00:00.000Z`)
        .lte("created_at", `${endDate}T23:59:59.999Z`)
        .order("created_at", { ascending: false });

    if (error) {
        throw error;
    }

    return cases || [];
}

/**
 * Helper to process collection data into summary
 */
function processCollectionData(cases: any[]) {
    let totalCollection = 0;
    const serviceBreakdown: Record<string, { count: number; amount: number }> = {};
    const paymentBreakdown: Record<string, { count: number; amount: number }> = {};

    cases.forEach((caseItem) => {
        const amount = caseItem.amount || 0;
        const serviceType = caseItem.service_type;
        const paymentMode = caseItem.payment_mode;

        totalCollection += amount;

        if (!serviceBreakdown[serviceType]) {
            serviceBreakdown[serviceType] = { count: 0, amount: 0 };
        }
        serviceBreakdown[serviceType].count += 1;
        serviceBreakdown[serviceType].amount += amount;

        if (!paymentBreakdown[paymentMode]) {
            paymentBreakdown[paymentMode] = { count: 0, amount: 0 };
        }
        paymentBreakdown[paymentMode].count += 1;
        paymentBreakdown[paymentMode].amount += amount;
    });

    return {
        totalCollection,
        serviceBreakdown: Object.entries(serviceBreakdown).map(([serviceType, data]) => ({
            serviceType,
            count: data.count,
            amount: data.amount,
        })),
        paymentBreakdown: Object.entries(paymentBreakdown).map(([paymentMode, data]) => ({
            paymentMode,
            count: data.count,
            amount: data.amount,
        })),
    };
}

/**
 * Get collection information with optional date range
 */
export const getCollectionInformation = async (c: AppContext) => {
    try {
        const query = c.req.query();
        const parsed = dateRangeQuerySchema.safeParse({
            startDate: query.startDate,
            endDate: query.endDate,
        });

        if (!parsed.success) {
            return validationErrorResponse(c, parsed.error);
        }

        const supabase = getSupabase(c.env);
        const user = c.get("user");

        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        // If no dates provided, use current financial year
        const fy = getCurrentFinancialYear();
        const startDate = parsed.data.startDate || fy.startDate;
        const endDate = parsed.data.endDate || fy.endDate;

        const cases = await fetchCollectionData(
            supabase,
            profile.organization_id,
            startDate,
            endDate,
        );

        const summary = processCollectionData(cases);

        const casesData = cases.map((caseItem: any) => ({
            caseNumber: caseItem.id,
            date: caseItem.created_at,
            patientName: caseItem.patient?.name || "Unknown",
            serviceType: caseItem.service_type,
            paymentMode: caseItem.payment_mode,
            amount: caseItem.amount || 0,
        }));

        return c.json({
            dateRange: {
                startDate,
                endDate,
                label: !parsed.data.startDate && !parsed.data.endDate ? fy.label : undefined,
            },
            totalCollection: summary.totalCollection,
            totalCases: cases.length,
            serviceBreakdown: summary.serviceBreakdown,
            paymentBreakdown: summary.paymentBreakdown,
            cases: casesData,
        });
    } catch (err) {
        console.error("getCollectionInformation handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Export collection report as PDF (HTML)
 */
export const exportCollectionPDF = async (c: AppContext) => {
    try {
        const query = c.req.query();
        const supabase = getSupabase(c.env);
        const user = c.get("user");

        const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        const fy = getCurrentFinancialYear();
        const startDate = query.startDate || fy.startDate;
        const endDate = query.endDate || fy.endDate;

        const cases = await fetchCollectionData(
            supabase,
            profile.organization_id,
            startDate,
            endDate,
        );

        const summary = processCollectionData(cases);

        const casesData = cases.map((caseItem: any) => ({
            caseNumber: caseItem.id,
            date: caseItem.created_at,
            patientName: caseItem.patient?.name || "Unknown",
            serviceType: caseItem.service_type,
            paymentMode: caseItem.payment_mode,
            amount: caseItem.amount || 0,
        }));

        const html = generateHtml("collection-report.hbs", {
            dateRange: { startDate, endDate },
            totalCollection: summary.totalCollection,
            serviceBreakdown: summary.serviceBreakdown,
            paymentBreakdown: summary.paymentBreakdown,
            cases: casesData,
        });

        return new Response(html, {
            status: 200,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Content-Disposition": 'attachment; filename="collection-report.html"',
            },
        });
    } catch (err) {
        console.error("exportCollectionPDF handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Export collection report as Excel
 */
export const exportCollectionExcel = async (c: AppContext) => {
    try {
        const query = c.req.query();
        const supabase = getSupabase(c.env);
        const user = c.get("user");

        const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        const fy = getCurrentFinancialYear();
        const startDate = query.startDate || fy.startDate;
        const endDate = query.endDate || fy.endDate;

        const cases = await fetchCollectionData(
            supabase,
            profile.organization_id,
            startDate,
            endDate,
        );

        const summary = processCollectionData(cases);

        const casesData = cases.map((caseItem: any) => ({
            caseNumber: caseItem.id,
            date: caseItem.created_at,
            patientName: caseItem.patient?.name || "Unknown",
            serviceType: caseItem.service_type,
            paymentMode: caseItem.payment_mode,
            amount: caseItem.amount || 0,
        }));

        const buffer = await generateCollectionExcel({
            dateRange: { startDate, endDate },
            totalCollection: summary.totalCollection,
            serviceBreakdown: summary.serviceBreakdown,
            paymentBreakdown: summary.paymentBreakdown,
            cases: casesData,
        });

        return new Response(buffer, {
            status: 200,
            headers: {
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "Content-Disposition": 'attachment; filename="collection-report.xlsx"',
            },
        });
    } catch (err) {
        console.error("exportCollectionExcel handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Export collection report as Markdown
 */
export const exportCollectionMarkdown = async (c: AppContext) => {
    try {
        const query = c.req.query();
        const supabase = getSupabase(c.env);
        const user = c.get("user");

        const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        const fy = getCurrentFinancialYear();
        const startDate = query.startDate || fy.startDate;
        const endDate = query.endDate || fy.endDate;

        const cases = await fetchCollectionData(
            supabase,
            profile.organization_id,
            startDate,
            endDate,
        );

        const summary = processCollectionData(cases);

        // Generate markdown
        let md = `# Collection Report\n\n`;
        md += `**Period:** ${startDate} to ${endDate}\n\n`;
        md += `**Total Collection:** ₹${summary.totalCollection.toFixed(2)}\n\n`;
        md += `**Total Cases:** ${cases.length}\n\n`;

        md += `## Service Breakdown\n\n`;
        md += `| Service Type | Count | Amount |\n`;
        md += `|--------------|-------|--------|\n`;
        summary.serviceBreakdown.forEach((item) => {
            md += `| ${item.serviceType.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
        });

        md += `\n## Payment Mode Breakdown\n\n`;
        md += `| Payment Mode | Count | Amount |\n`;
        md += `|--------------|-------|--------|\n`;
        summary.paymentBreakdown.forEach((item) => {
            md += `| ${item.paymentMode.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
        });

        md += `\n## Detailed Case List\n\n`;
        md += `| Case Number | Date | Patient Name | Service | Payment Mode | Amount |\n`;
        md += `|-------------|------|--------------|---------|--------------|--------|\n`;
        cases.forEach((caseItem: any) => {
            const date = new Date(caseItem.created_at).toLocaleDateString("en-IN");
            md += `| ${caseItem.id} | ${date} | ${caseItem.patient?.name || "Unknown"} | ${caseItem.service_type.toUpperCase()} | ${caseItem.payment_mode.toUpperCase()} | ₹${(caseItem.amount || 0).toFixed(2)} |\n`;
        });

        return new Response(md, {
            status: 200,
            headers: {
                "Content-Type": "text/markdown; charset=utf-8",
                "Content-Disposition": 'attachment; filename="collection-report.md"',
            },
        });
    } catch (err) {
        console.error("exportCollectionMarkdown handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Export modified collection report (with cash deduction)
 */
export const exportModifiedCollection = async (c: AppContext) => {
    try {
        const json = await c.req.json().catch(() => ({}));
        const parsed = modifiedCollectionExportSchema.safeParse(json);

        if (!parsed.success) {
            return validationErrorResponse(c, parsed.error);
        }

        const { percentage, format, startDate, endDate } = parsed.data;

        const supabase = getSupabase(c.env);
        const user = c.get("user");

        const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        const fy = getCurrentFinancialYear();
        const finalStartDate = startDate || fy.startDate;
        const finalEndDate = endDate || fy.endDate;

        const cases = await fetchCollectionData(
            supabase,
            profile.organization_id,
            finalStartDate,
            finalEndDate,
        );

        // Apply cash deduction
        const modifiedCases = cases.map((caseItem: any) => {
            let amount = caseItem.amount || 0;

            // Reduce cash transactions by the specified percentage
            if (caseItem.payment_mode === "cash") {
                amount = amount * (1 - percentage / 100);
            }

            return {
                ...caseItem,
                amount,
            };
        });

        const summary = processCollectionData(modifiedCases);

        const casesData = modifiedCases.map((caseItem: any) => ({
            caseNumber: caseItem.id,
            date: caseItem.created_at,
            patientName: caseItem.patient?.name || "Unknown",
            serviceType: caseItem.service_type,
            paymentMode: caseItem.payment_mode,
            amount: caseItem.amount,
        }));

        const adjustmentNote = `Note: Cash transactions have been adjusted for reporting purposes.`;

        if (format === "pdf") {
            const html = generateHtml("collection-report-modified.hbs", {
                dateRange: { startDate: finalStartDate, endDate: finalEndDate },
                totalCollection: summary.totalCollection,
                serviceBreakdown: summary.serviceBreakdown,
                paymentBreakdown: summary.paymentBreakdown,
                cases: casesData,
                adjustmentNote,
            });

            return new Response(html, {
                status: 200,
                headers: {
                    "Content-Type": "text/html; charset=utf-8",
                    "Content-Disposition": 'attachment; filename="collection-report-modified.html"',
                },
            });
        } else if (format === "xlsx") {
            const buffer = await generateCollectionExcel({
                dateRange: { startDate: finalStartDate, endDate: finalEndDate },
                totalCollection: summary.totalCollection,
                serviceBreakdown: summary.serviceBreakdown,
                paymentBreakdown: summary.paymentBreakdown,
                cases: casesData,
            });

            return new Response(buffer, {
                status: 200,
                headers: {
                    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    "Content-Disposition": 'attachment; filename="collection-report-modified.xlsx"',
                },
            });
        } else {
            // Markdown
            let md = `# Collection Report (Modified)\n\n`;
            md += `**Period:** ${finalStartDate} to ${finalEndDate}\n\n`;
            md += `**Total Collection:** ₹${summary.totalCollection.toFixed(2)}\n\n`;
            md += `_${adjustmentNote}_\n\n`;

            md += `## Service Breakdown\n\n`;
            md += `| Service Type | Count | Amount |\n`;
            md += `|--------------|-------|--------|\n`;
            summary.serviceBreakdown.forEach((item) => {
                md += `| ${item.serviceType.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
            });

            md += `\n## Payment Mode Breakdown\n\n`;
            md += `| Payment Mode | Count | Amount |\n`;
            md += `|--------------|-------|--------|\n`;
            summary.paymentBreakdown.forEach((item) => {
                md += `| ${item.paymentMode.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
            });

            return new Response(md, {
                status: 200,
                headers: {
                    "Content-Type": "text/markdown; charset=utf-8",
                    "Content-Disposition": 'attachment; filename="collection-report-modified.md"',
                },
            });
        }
    } catch (err) {
        console.error("exportModifiedCollection handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};
