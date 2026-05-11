import { getCurrentFinancialYear } from "../utils/financialYear";
import { generateHtml } from "../utils/pdfExport";
import { generateCollectionExcel } from "../utils/excelExport";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { cases as casesSchema, users, visits as visitsSchema } from "../db/schema";
import { eq, and, sql, gte, lte } from "drizzle-orm";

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
  env: Env,
  organizationId: string,
  startDate: string,
  endDate: string,
) {
  const db = getDrizzle(env);
  const start = new Date(`${startDate}T00:00:00.000+05:30`);
  const end   = new Date(`${endDate}T23:59:59.999+05:30`);

  // Fetch cases
  const casesData = await db.query.cases.findMany({
    where: and(
      eq(casesSchema.organizationId, organizationId),
      eq(casesSchema.isDeleted, false),
      gte(casesSchema.createdAt, start),
      lte(casesSchema.createdAt, end)
    ),
    with: {
      patient: { columns: { name: true } }
    },
    orderBy: [sql`${casesSchema.createdAt} DESC`]
  });

  // Fetch visits
  const visitsData = await db.query.visits.findMany({
    where: and(
      eq(visitsSchema.organizationId, organizationId),
      gte(visitsSchema.visitDate, start),
      lte(visitsSchema.visitDate, end)
    ),
    with: {
      case: {
        with: {
          patient: { columns: { name: true } }
        }
      }
    },
    orderBy: [sql`${visitsSchema.visitDate} DESC`]
  });

  const mappedCases = casesData.map((c: any) => ({
    id: c.id,
    case_number: c.caseNumber,
    service_type: c.serviceType,
    amount: c.amount,
    payment_mode: c.paymentMode,
    created_at: c.createdAt,
    patient: c.patient,
    is_revisit: false
  }));

  const mappedVisits = visitsData.map((v: any) => ({
    id: v.id,
    case_number: v.case?.caseNumber || '—',
    service_type: v.case?.serviceType || 'Other',
    amount: v.amount,
    payment_mode: v.paymentMode,
    created_at: v.visitDate,
    patient: v.case?.patient || { name: '—' },
    is_revisit: true,
    reason: v.reason
  }));

  return [...mappedCases, ...mappedVisits].sort((a, b) => 
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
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


// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const getCollectionInformationService = async (
  env: Env,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

    const cases = await fetchCollectionData(env, profileData.organizationId, startDate, endDate);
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
  env: Env,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<ExportPayload>> => {
  try {
    const db = getDrizzle(env);
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

    const cases = await fetchCollectionData(env, profileData.organizationId, startDate, endDate);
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
        filename: "collection-report.pdf",
      },
    };
  } catch (err) {
    captureServiceError(err, "exportCollectionPDFService");
    return { error: "An unexpected error occurred while exporting collection PDF", status: 500 };
  }
};

export const exportCollectionExcelService = async (
  env: Env,
  userId: string,
  startDateParam?: string,
  endDateParam?: string,
): Promise<ServiceResult<ExportPayload>> => {
  try {
    const db = getDrizzle(env);
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const startDate = startDateParam || fy.startDate;
    const endDate = endDateParam || fy.endDate;

    const cases = await fetchCollectionData(env, profileData.organizationId, startDate, endDate);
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


export const exportModifiedCollectionService = async (
  env: Env,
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
    const db = getDrizzle(env);
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const fy = getCurrentFinancialYear();
    const finalStartDate = body.startDate || fy.startDate;
    const finalEndDate = body.endDate || fy.endDate;

    const cases = await fetchCollectionData(env, profileData.organizationId, finalStartDate, finalEndDate);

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
          filename: "collection-report-modified.pdf",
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
      return { error: "Unsupported format", status: 400 };
    }
  } catch (err) {
    captureServiceError(err, "exportModifiedCollectionService");
    return { error: "An unexpected error occurred while exporting modified collection", status: 500 };
  }
};