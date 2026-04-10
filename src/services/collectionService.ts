import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentFinancialYear } from "../utils/financialYear";
import { generateHtml } from "../utils/pdfExport";
import { generateCollectionExcel } from "../utils/excelExport";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import { cases as casesSchema, profiles } from "../db/schema";
import { eq, and, sql } from "drizzle-orm";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

interface CollectionSummary {
  totalCollection: number;
  cashTotal: number;
  onlineTotal: number;
  serviceBreakdown: Record<string, { count: number; totalAmount: number }>;
}

interface ExportPayload {
  content: string | ArrayBuffer | Buffer;
  contentType: string;
  filename: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────

async function fetchCollectionData(
  supabase: SupabaseClient,
  organizationId: string,
  startDate: string,
  endDate: string,
) {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const start = new Date(`${startDate}T00:00:00.000+05:30`);
    const end   = new Date(`${endDate}T23:59:59.999+05:30`);

    const data = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.organizationId, organizationId),
        eq(casesSchema.isDeleted, false),
        sql`${casesSchema.createdAt} >= ${start}`,
        sql`${casesSchema.createdAt} <= ${end}`
      ),
      with: {
        patient: { columns: { name: true } }
      },
      orderBy: [sql`${casesSchema.createdAt} DESC`]
    });

    return data.map((c: any) => ({
      id: c.id,
      case_number: c.caseNumber,
      service_type: c.serviceType,
      amount: c.amount,
      payment_mode: c.paymentMode,
      created_at: c.createdAt,
      patient: c.patient
    }));
  }

  const { data: cases, error } = await supabase
    .from("cases")
    .select(`
      id,
      case_number,
      service_type,
      amount,
      payment_mode,
      created_at,
      patient:patients (
        name
      )
    `)
    .eq("organization_id", organizationId)
    .eq("is_deleted", false)
    // Use IST (+05:30) for date range filtering to match dashboard queries
    // Ensures consistency between collection exports and dashboard totals
    .gte("created_at", `${startDate}T00:00:00.000+05:30`)
    .lte("created_at", `${endDate}T23:59:59.999+05:30`)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return cases || [];
}

function processCollectionData(cases: any[]): CollectionSummary {
  let totalCollection = 0;
  let cashTotal = 0;
  let onlineTotal = 0;
  const serviceBreakdown: Record<string, { count: number; totalAmount: number }> = {};

  cases.forEach((caseItem: any) => {
    const amount = Number(caseItem.amount || 0);
    const serviceType = caseItem.service_type;
    const paymentMode = caseItem.payment_mode;

    totalCollection += amount;

    if (paymentMode === "Cash") {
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

function buildExportData(cases: any[], summary: CollectionSummary) {
  const serviceArr = Object.entries(summary.serviceBreakdown).map(([serviceType, d]: [string, any]) => ({
    serviceType,
    count: d.count,
    amount: d.totalAmount,
  }));

  const paymentMap: Record<string, { count: number; amount: number }> = {};
  cases.forEach((c: any) => {
    const mode = c.payment_mode || "Other";
    const amt = Number(c.amount || 0);
    if (!paymentMap[mode]) paymentMap[mode] = { count: 0, amount: 0 };
    paymentMap[mode].count += 1;
    paymentMap[mode].amount += amt;
  });
  const paymentArr = Object.entries(paymentMap).map(([paymentMode, d]: [string, any]) => ({
    paymentMode,
    count: d.count,
    amount: d.amount,
  }));

  const casesData = cases.map((caseItem: any) => ({
    caseNumber: caseItem.case_number || "—",
    date: caseItem.created_at,
    patientName: caseItem.patient?.name || "Unknown",
    serviceType: caseItem.service_type,
    paymentMode: caseItem.payment_mode,
    amount: Number(caseItem.amount || 0),
  }));

  return { serviceArr, paymentArr, casesData };
}

function buildMarkdown(
  startDate: string,
  endDate: string,
  summary: CollectionSummary,
  totalCases: number,
  serviceArr: ReturnType<typeof buildExportData>["serviceArr"],
  paymentArr: ReturnType<typeof buildExportData>["paymentArr"],
  casesData: ReturnType<typeof buildExportData>["casesData"],
  heading = "Collection Report",
  note?: string,
): string {
  let md = `# ${heading}\n\n`;
  md += `**Period:** ${startDate} to ${endDate}\n\n`;
  md += `**Total Collection:** ₹${summary.totalCollection.toFixed(2)}\n\n`;
  if (totalCases) md += `**Total Cases:** ${totalCases}\n\n`;
  if (note) md += `_${note}_\n\n`;

  md += `## Service Breakdown\n\n`;
  md += `| Service Type | Count | Amount |\n`;
  md += `|--------------|-------|--------|\n`;
  serviceArr.forEach((item) => {
    md += `| ${item.serviceType.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
  });

  md += `\n## Payment Mode Breakdown\n\n`;
  md += `| Payment Mode | Count | Amount |\n`;
  md += `|--------------|-------|--------|\n`;
  paymentArr.forEach((item: any) => {
    md += `| ${item.paymentMode.toUpperCase()} | ${item.count} | ₹${item.amount.toFixed(2)} |\n`;
  });

  if (casesData.length) {
    md += `\n## Detailed Case List\n\n`;
    md += `| Case Number | Date | Patient Name | Service | Payment Mode | Amount |\n`;
    md += `|-------------|------|--------------|---------|--------------|--------|\n`;
    casesData.forEach((c: any) => {
      const date = new Date(c.date).toLocaleDateString("en-IN");
      md += `| ${c.caseNumber} | ${date} | ${c.patientName} | ${c.serviceType.toUpperCase()} | ${c.paymentMode.toUpperCase()} | ₹${c.amount.toFixed(2)} |\n`;
    });
  }

  return md;
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const getCollectionInformationService = async (
  supabase: SupabaseClient,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      const fy = getCurrentFinancialYear();
      const startDate = startDateParam || fy.startDate;
      const endDate = endDateParam || fy.endDate;

      const cases = await fetchCollectionData(supabase, profileData.organizationId, startDate, endDate);
      const summary = processCollectionData(cases);

      const casesData = cases.map((caseItem: any) => ({
        id: caseItem.id,
        case_number: caseItem.case_number || "—",
        patient_name: caseItem.patient?.name || "Unknown",
        service_type: caseItem.service_type,
        payment_mode: caseItem.payment_mode,
        amount: caseItem.amount || 0,
        created_at: caseItem.created_at,
      }));

      return {
        data: {
          dateRange: {
            startDate,
            endDate,
            label: !startDateParam && !endDateParam ? fy.label : undefined,
          },
          totalCollection: summary.totalCollection,
          totalAmount: summary.totalCollection,
          cashTotal: summary.cashTotal,
          onlineTotal: summary.onlineTotal,
          totalCases: cases.length,
          serviceBreakdown: summary.serviceBreakdown,
          cases: casesData,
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

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

    const cases = await fetchCollectionData(supabase, profile.organization_id, startDate, endDate);
    const summary = processCollectionData(cases);

    const casesData = cases.map((caseItem: any) => ({
      id: caseItem.id,
      case_number: caseItem.case_number || "—",
      patient_name: caseItem.patient?.name || "Unknown",
      service_type: caseItem.service_type,
      payment_mode: caseItem.payment_mode,
      amount: caseItem.amount || 0,
      created_at: caseItem.created_at,
    }));

    return {
      data: {
        dateRange: {
          startDate,
          endDate,
          label: !startDateParam && !endDateParam ? fy.label : undefined,
        },
        totalCollection: summary.totalCollection,
        totalAmount: summary.totalCollection,
        cashTotal: summary.cashTotal,
        onlineTotal: summary.onlineTotal,
        totalCases: cases.length,
        serviceBreakdown: summary.serviceBreakdown,
        cases: casesData,
      },
    };
  } catch (err) {
    captureServiceError(err, "getCollectionInformationService");
    return { error: "An unexpected error occurred while fetching collection data", status: 500 };
  }
};

export const exportCollectionPDFService = async (
  supabase: SupabaseClient,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<ExportPayload>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      const fy = getCurrentFinancialYear();
      const startDate = startDateParam || fy.startDate;
      const endDate = endDateParam || fy.endDate;

      const cases = await fetchCollectionData(supabase, profileData.organizationId, startDate, endDate);
      const summary = processCollectionData(cases);
      const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

      const html = generateHtml("collection-report.hbs", {
        dateRange: { startDate, endDate },
        totalCollection: summary.totalCollection,
        serviceBreakdown: serviceArr,
        paymentBreakdown: paymentArr,
        cases: casesData,
      });

      return {
        data: {
          content: html,
          contentType: "text/html; charset=utf-8",
          filename: "collection-report.html",
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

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

    return {
      data: {
        content: html,
        contentType: "text/html; charset=utf-8",
        filename: "collection-report.html",
      },
    };
  } catch (err) {
    captureServiceError(err, "exportCollectionPDFService");
    return { error: "An unexpected error occurred while exporting collection PDF", status: 500 };
  }
};

export const exportCollectionExcelService = async (
  supabase: SupabaseClient,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<ExportPayload>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      const fy = getCurrentFinancialYear();
      const startDate = startDateParam || fy.startDate;
      const endDate = endDateParam || fy.endDate;

      const cases = await fetchCollectionData(supabase, profileData.organizationId, startDate, endDate);
      const summary = processCollectionData(cases);
      const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

      const buffer = await generateCollectionExcel({
        dateRange: { startDate, endDate },
        totalCollection: summary.totalCollection,
        serviceBreakdown: serviceArr,
        paymentBreakdown: paymentArr,
        cases: casesData,
      });

      return {
        data: {
          content: buffer,
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          filename: "collection-report.xlsx",
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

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

    return {
      data: {
        content: buffer,
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename: "collection-report.xlsx",
      },
    };
  } catch (err) {
    captureServiceError(err, "exportCollectionExcelService");
    return { error: "An unexpected error occurred while exporting collection Excel", status: 500 };
  }
};

export const exportCollectionMarkdownService = async (
  supabase: SupabaseClient,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<ExportPayload>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      const fy = getCurrentFinancialYear();
      const startDate = startDateParam || fy.startDate;
      const endDate = endDateParam || fy.endDate;

      const cases = await fetchCollectionData(supabase, profileData.organizationId, startDate, endDate);
      const summary = processCollectionData(cases);
      const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

      const md = buildMarkdown(startDate, endDate, summary, cases.length, serviceArr, paymentArr, casesData);

      return {
        data: {
          content: md,
          contentType: "text/markdown; charset=utf-8",
          filename: "collection-report.md",
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

    const cases = await fetchCollectionData(supabase, profile.organization_id, startDate, endDate);
    const summary = processCollectionData(cases);
    const { serviceArr, paymentArr, casesData } = buildExportData(cases, summary);

    const md = buildMarkdown(startDate, endDate, summary, cases.length, serviceArr, paymentArr, casesData);

    return {
      data: {
        content: md,
        contentType: "text/markdown; charset=utf-8",
        filename: "collection-report.md",
      },
    };
  } catch (err) {
    captureServiceError(err, "exportCollectionMarkdownService");
    return { error: "An unexpected error occurred while exporting collection Markdown", status: 500 };
  }
};

export const exportModifiedCollectionService = async (
  supabase: SupabaseClient,
  userId: string,
  body: {
    percentage: number;
    format: string;
    startDate?: string;
    endDate?: string;
    targetAmount?: number;
  },
): Promise<ServiceResult<ExportPayload>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const db = getDrizzle(env);
      const profileData = await db.query.profiles.findFirst({
        where: eq(profiles.id, userId),
        columns: { organizationId: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      const fy = getCurrentFinancialYear();
      const finalStartDate = body.startDate || fy.startDate;
      const finalEndDate = body.endDate || fy.endDate;

      const cases = await fetchCollectionData(supabase, profileData.organizationId, finalStartDate, finalEndDate);

      let actualTotal = 0;
      let actualCashTotal = 0;
      cases.forEach((c: any) => {
        const amt = Number(c.amount || 0);
        actualTotal += amt;
        if (c.payment_mode === "Cash") actualCashTotal += amt;
      });

      let cashReduction = 0;
      if (body.targetAmount !== undefined && body.targetAmount !== null) {
        cashReduction = actualTotal - Number(body.targetAmount);
        if (cashReduction < 0) cashReduction = 0;
        if (cashReduction > actualCashTotal) cashReduction = actualCashTotal;
      } else {
        cashReduction = actualCashTotal * (body.percentage / 100);
      }

      const cashRatio = actualCashTotal > 0 ? (actualCashTotal - cashReduction) / actualCashTotal : 1;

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

      if (body.format === "pdf") {
        const html = generateHtml("collection-report-modified.hbs", {
          dateRange: { startDate: finalStartDate, endDate: finalEndDate },
          totalCollection: summary.totalCollection,
          serviceBreakdown: serviceArr,
          paymentBreakdown: paymentArr,
          cases: casesData,
          adjustmentNote,
        });

        return {
          data: {
            content: html,
            contentType: "text/html; charset=utf-8",
            filename: "collection-report-modified.html",
          },
        };
      } else if (body.format === "xlsx") {
        const buffer = await generateCollectionExcel({
          dateRange: { startDate: finalStartDate, endDate: finalEndDate },
          totalCollection: summary.totalCollection,
          serviceBreakdown: serviceArr,
          paymentBreakdown: paymentArr,
          cases: casesData,
        });

        return {
          data: {
            content:     buffer,
            contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            filename:    "collection-report-modified.xlsx",
          },
        };
      } else {
        const md = buildMarkdown(
          finalStartDate,
          finalEndDate,
          summary,
          0,
          serviceArr,
          paymentArr,
          [],
          "Collection Report (Modified)",
          adjustmentNote,
        );

        return {
          data: {
            content: md,
            contentType: "text/markdown; charset=utf-8",
            filename: "collection-report-modified.md",
          },
        };
      }
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const finalStartDate = body.startDate || fy.startDate;
    const finalEndDate = body.endDate || fy.endDate;

    const cases = await fetchCollectionData(supabase, profile.organization_id, finalStartDate, finalEndDate);

    let actualTotal = 0;
    let actualCashTotal = 0;
    cases.forEach((c: any) => {
      const amt = Number(c.amount || 0);
      actualTotal += amt;
      if (c.payment_mode === "Cash") actualCashTotal += amt;
    });

    let cashReduction = 0;
    if (body.targetAmount !== undefined && body.targetAmount !== null) {
      cashReduction = actualTotal - Number(body.targetAmount);
      if (cashReduction < 0) cashReduction = 0;
      if (cashReduction > actualCashTotal) cashReduction = actualCashTotal;
    } else {
      cashReduction = actualCashTotal * (body.percentage / 100);
    }

    const cashRatio = actualCashTotal > 0 ? (actualCashTotal - cashReduction) / actualCashTotal : 1;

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

    if (body.format === "pdf") {
      const html = generateHtml("collection-report-modified.hbs", {
        dateRange: { startDate: finalStartDate, endDate: finalEndDate },
        totalCollection: summary.totalCollection,
        serviceBreakdown: serviceArr,
        paymentBreakdown: paymentArr,
        cases: casesData,
        adjustmentNote,
      });

      return {
        data: {
          content: html,
          contentType: "text/html; charset=utf-8",
          filename: "collection-report-modified.html",
        },
      };
    } else if (body.format === "xlsx") {
      const buffer = await generateCollectionExcel({
        dateRange: { startDate: finalStartDate, endDate: finalEndDate },
        totalCollection: summary.totalCollection,
        serviceBreakdown: serviceArr,
        paymentBreakdown: paymentArr,
        cases: casesData,
      });

      return {
        data: {
          content: buffer,
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          filename: "collection-report-modified.xlsx",
        },
      };
    } else {
      const md = buildMarkdown(
        finalStartDate,
        finalEndDate,
        summary,
        0,
        serviceArr,
        paymentArr,
        [],
        "Collection Report (Modified)",
        adjustmentNote,
      );

      return {
        data: {
          content: md,
          contentType: "text/markdown; charset=utf-8",
          filename: "collection-report-modified.md",
        },
      };
    }
  } catch (err) {
    captureServiceError(err, "exportModifiedCollectionService");
    return { error: "An unexpected error occurred while exporting modified collection", status: 500 };
  }
};