import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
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
      case_number,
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
        .eq("is_deleted", false)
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
    let cashTotal = 0;
    let onlineTotal = 0;
    const serviceBreakdown: Record<string, { count: number; totalAmount: number }> = {};

    cases.forEach((caseItem) => {
        const amount = Number(caseItem.amount || 0);
        const serviceType = caseItem.service_type;
        const paymentMode = caseItem.payment_mode;

        totalCollection += amount;

        if (paymentMode === 'Cash') {
            cashTotal += amount;
        } else {
            onlineTotal += amount;
        }

        if (!serviceBreakdown[serviceType]) {
            serviceBreakdown[serviceType] = { count: 0, totalAmount: 0 };
        }
        serviceBreakdown[serviceType].count += 1;
        serviceBreakdown[serviceType].totalAmount += amount;
    });

    return { totalCollection, cashTotal, onlineTotal, serviceBreakdown };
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

        const supabase = getSupabaseAdmin(c.env);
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
            id: caseItem.id,
            case_number: caseItem.case_number || '—',
            patient_name: caseItem.patient?.name || "Unknown",
            service_type: caseItem.service_type,
            payment_mode: caseItem.payment_mode,
            amount: caseItem.amount || 0,
            created_at: caseItem.created_at,
        }));

        return c.json({
            dateRange: {
                startDate,
                endDate,
                label: !parsed.data.startDate && !parsed.data.endDate ? fy.label : undefined,
            },
            totalCollection: summary.totalCollection,
            totalAmount: summary.totalCollection,
            cashTotal: summary.cashTotal,
            onlineTotal: summary.onlineTotal,
            totalCases: cases.length,
            serviceBreakdown: summary.serviceBreakdown,
            cases: casesData,
        });
    } catch (err) {
        console.error("getCollectionInformation handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Helper to build payment breakdown + service breakdown arrays for export templates
 */
function buildExportData(cases: any[], summary: ReturnType<typeof processCollectionData>) {
    const serviceArr = Object.entries(summary.serviceBreakdown).map(([serviceType, d]) => ({
        serviceType,
        count: d.count,
        amount: d.totalAmount,
    }));

    const paymentMap: Record<string, { count: number; amount: number }> = {};
    cases.forEach((c: any) => {
        const mode = c.payment_mode || 'Other';
        const amt = Number(c.amount || 0);
        if (!paymentMap[mode]) paymentMap[mode] = { count: 0, amount: 0 };
        paymentMap[mode].count += 1;
        paymentMap[mode].amount += amt;
    });
    const paymentArr = Object.entries(paymentMap).map(([paymentMode, d]) => ({
        paymentMode,
        count: d.count,
        amount: d.amount,
    }));

    const casesData = cases.map((caseItem: any) => ({
        caseNumber: caseItem.case_number || '—',
        date: caseItem.created_at,
        patientName: caseItem.patient?.name || "Unknown",
        serviceType: caseItem.service_type,
        paymentMode: caseItem.payment_mode,
        amount: Number(caseItem.amount || 0),
    }));

    return { serviceArr, paymentArr, casesData };
}

/**
 * Export collection report as PDF (HTML)
 */
export const exportCollectionPDF = async (c: AppContext) => {
    try {
        const query = c.req.query();
        const supabase = getSupabaseAdmin(c.env);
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

        const cases = await fetchCollectionData(supabase, profile.organization_id, startDate, endDate);
        const summary = processCollectionData(cases);
        const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

        const html = generateHtml("collection-report.hbs", {
            dateRange: { startDate, endDate },
            totalCollection: summary.totalCollection,
            serviceBreakdown: serviceArr,
            paymentBreakdown: paymentArr,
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
        const supabase = getSupabaseAdmin(c.env);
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

        const cases = await fetchCollectionData(supabase, profile.organization_id, startDate, endDate);
        const summary = processCollectionData(cases);
        const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

        const buffer = await generateCollectionExcel({
            dateRange: { startDate, endDate },
            totalCollection: summary.totalCollection,
            serviceBreakdown: serviceArr,
            paymentBreakdown: paymentArr,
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
        const supabase = getSupabaseAdmin(c.env);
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

        const cases = await fetchCollectionData(supabase, profile.organization_id, startDate, endDate);
        const summary = processCollectionData(cases);
        const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

        let md = `# Collection Report\n\n`;
        md += `**Period:** ${startDate} to ${endDate}\n\n`;
        md += `**Total Collection:** ₹${summary.totalCollection.toFixed(2)}\n\n`;
        md += `**Total Cases:** ${cases.length}\n\n`;

        md += `## Service Breakdown\n\n`;
        md += `| Service Type | Count | Amount |\n`;
        md += `|--------------|-------|--------|\n`;
        serviceArr.forEach((item: any) => {
            md += `| ${item.serviceType.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
        });

        md += `\n## Payment Mode Breakdown\n\n`;
        md += `| Payment Mode | Count | Amount |\n`;
        md += `|--------------|-------|--------|\n`;
        paymentArr.forEach((item: any) => {
            md += `| ${item.paymentMode.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
        });

        md += `\n## Detailed Case List\n\n`;
        md += `| Case Number | Date | Patient Name | Service | Payment Mode | Amount |\n`;
        md += `|-------------|------|--------------|---------|--------------|--------|\n`;
        casesData.forEach((c: any) => {
            const date = new Date(c.date).toLocaleDateString("en-IN");
            md += `| ${c.caseNumber} | ${date} | ${c.patientName} | ${c.serviceType.toUpperCase()} | ${c.paymentMode.toUpperCase()} | ₹${c.amount.toFixed(2)} |\n`;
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
 * Export modified collection report.
 * Accepts EITHER a percentage to reduce cash by, OR a targetAmount.
 * If targetAmount is provided, the difference from actual total is deducted from cash.
 * Only cash amounts are adjusted — online payments stay unchanged.
 */
export const exportModifiedCollection = async (c: AppContext) => {
    try {
        const json = await c.req.json().catch(() => ({}));
        const parsed = modifiedCollectionExportSchema.safeParse(json);

        if (!parsed.success) {
            return validationErrorResponse(c, parsed.error);
        }

        const { percentage, format, startDate, endDate } = parsed.data;
        const targetAmount = (json as any).targetAmount;

        const supabase = getSupabaseAdmin(c.env);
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

        const cases = await fetchCollectionData(supabase, profile.organization_id, finalStartDate, finalEndDate);

        // Calculate actual totals
        let actualTotal = 0;
        let actualCashTotal = 0;
        cases.forEach((c: any) => {
            const amt = Number(c.amount || 0);
            actualTotal += amt;
            if (c.payment_mode === "Cash") actualCashTotal += amt;
        });

        // Determine the cash reduction
        let cashReduction = 0;
        if (targetAmount !== undefined && targetAmount !== null) {
            // User specified a target total — reduce cash to meet it
            cashReduction = actualTotal - Number(targetAmount);
            if (cashReduction < 0) cashReduction = 0;
            if (cashReduction > actualCashTotal) cashReduction = actualCashTotal;
        } else {
            // Use percentage to reduce cash
            cashReduction = actualCashTotal * (percentage / 100);
        }

        const cashRatio = actualCashTotal > 0 ? (actualCashTotal - cashReduction) / actualCashTotal : 1;

        // Apply cash reduction proportionally across cash cases
        const modifiedCases = cases.map((caseItem: any) => {
            let amount = Number(caseItem.amount || 0);
            if (caseItem.payment_mode === "Cash") {
                amount = Math.round(amount * cashRatio);
            }
            return { ...caseItem, amount };
        });

        const summary = processCollectionData(modifiedCases);
        const { serviceArr, paymentArr, casesData } = buildExportData(modifiedCases, summary);
        const adjustmentNote = `Note: Cash transactions have been adjusted for reporting purposes.`;

        if (format === "pdf") {
            const html = generateHtml("collection-report-modified.hbs", {
                dateRange: { startDate: finalStartDate, endDate: finalEndDate },
                totalCollection: summary.totalCollection,
                serviceBreakdown: serviceArr,
                paymentBreakdown: paymentArr,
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
                serviceBreakdown: serviceArr,
                paymentBreakdown: paymentArr,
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
            let md = `# Collection Report (Modified)\n\n`;
            md += `**Period:** ${finalStartDate} to ${finalEndDate}\n\n`;
            md += `**Total Collection:** ₹${summary.totalCollection.toFixed(2)}\n\n`;
            md += `_${adjustmentNote}_\n\n`;

            md += `## Service Breakdown\n\n`;
            md += `| Service Type | Count | Amount |\n`;
            md += `|--------------|-------|--------|\n`;
            serviceArr.forEach((item: any) => {
                md += `| ${item.serviceType.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
            });

            md += `\n## Payment Mode Breakdown\n\n`;
            md += `| Payment Mode | Count | Amount |\n`;
            md += `|--------------|-------|--------|\n`;
            paymentArr.forEach((item: any) => {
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

