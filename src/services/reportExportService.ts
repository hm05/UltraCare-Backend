import { sendMail } from "../utils/mailer";
import { captureServiceError } from "../utils/sentry";
import { generateHtml } from "../utils/pdfExport";
import { generateFormFFromCase } from "../utils/formFGenerator";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { getSignedUrlHandlerService } from "./uploadService";
import { 
  users, 
  caseReports, 
  cases as casesSchema, 
  patients, 
  reportAttachments,
  organizations 
} from "../db/schema";
import { eq, and, sql } from "drizzle-orm";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Simple Template Functions (Cloudflare Workers compatible)
// ─────────────────────────────────────────────────────────────────────────────

function generateHtmlTemplate(context: any, singleReportOnly: boolean = false): string {
  // Escape text content but preserve HTML in report content
  const escapeText = (text: string | null | undefined): string => {
    if (text == null) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
  
  // For report content - preserve HTML formatting (bold, italic, lists, etc.) and newlines
  const renderReportContent = (content: string | null | undefined): string => {
    if (content == null) return '';
    // Keep HTML tags intact, convert newlines to <br> for proper rendering
    return content.replace(/\n/g, '<br>');
  };

  const reportContent = renderReportContent(context.report.content);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Diagnostic Report - ${escapeText(context.patient.name)}</title>
    <style>
      :root {
        --bg-color: #ffffff;
        --text-color: #000000;
        --text-secondary: #333333;
        --border-color: #000000;
        --header-bg: #ffffff;
      }
      @media (prefers-color-scheme: dark) {
        :root {
          --bg-color: #1a1a1a;
          --text-color: #ffffff;
          --text-secondary: #cccccc;
          --border-color: #444444;
          --header-bg: #2a2a2a;
        }
      }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        margin: 40px auto;
        max-width: 800px;
        background: var(--bg-color);
        color: var(--text-color);
        line-height: 1.6;
        padding: 20px;
      }
      .header {
        border-bottom: 2px solid var(--border-color);
        padding-bottom: 20px;
        margin-bottom: 30px;
        background: var(--header-bg);
      }
      h1 { margin: 0 0 4px; font-size: 28px; font-weight: 700; color: var(--text-color); }
      .meta { font-size: 14px; color: var(--text-secondary); margin: 0; }
      h2 { margin: 24px 0 12px; font-size: 18px; color: var(--text-color); border-bottom: 1px solid var(--border-color); padding-bottom: 6px; }
      h3 { margin: 16px 0 8px; font-size: 16px; color: var(--text-color); }
      table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 15px; }
      td { padding: 8px 12px; vertical-align: top; border-bottom: 1px solid var(--border-color); color: var(--text-color); }
      .label { font-weight: 700; width: 35%; color: var(--text-secondary); }
      .content-block { padding: 16px; margin-bottom: 16px; border: 1px solid var(--border-color); background: var(--header-bg); border-radius: 8px; }
      .content-block ul, .content-block ol { margin: 8px 0; padding-left: 24px; }
      .content-block li { margin: 4px 0; }
      .content-block strong { font-weight: 700; }
      .content-block em { font-style: italic; }
      .content-block u { text-decoration: underline; }
      .content-block s { text-decoration: line-through; }
      .content-block sub { font-size: 0.75em; vertical-align: sub; }
      .content-block sup { font-size: 0.75em; vertical-align: super; }
      .report-item { margin-bottom: 20px; }
      .signature { margin-top: 60px; padding-top: 20px; border-top: 1px dashed var(--border-color); display: inline-block; min-width: 250px; color: var(--text-color); }
      .report-content { line-height: 1.7; }
      .report-content p { margin: 8px 0; }
      @media print {
        body { margin: 0; padding: 20px; background: #fff !important; color: #000 !important; }
        .content-block { border: 1px solid #000; background: #fff !important; }
        h1, h2, h3 { color: #000 !important; }
        td { color: #000 !important; }
      }
    </style>
  </head>
  <body>
    <div class="header">
      <h1>Diagnostic Report</h1>
      <p class="meta">Generated: ${escapeText(context.generatedAt)}</p>
    </div>

    <h2>Patient Information</h2>
    <table>
      <tr><td class="label">Name</td><td>${escapeText(context.patient.name)}</td></tr>
      <tr><td class="label">Age</td><td>${escapeText(context.patient.age)}</td></tr>
      <tr><td class="label">Address</td><td>${escapeText(context.patient.address)}</td></tr>
      <tr><td class="label">Guardian</td><td>${escapeText(context.patient.guardian_name)}</td></tr>
      <tr><td class="label">Phone</td><td>${escapeText(context.patient.phone)}</td></tr>
    </table>

    <h2>Case Details</h2>
    <table>
      <tr><td class="label">Case Number</td><td>${escapeText(context.case.id)}</td></tr>
      <tr><td class="label">Service Type</td><td>${escapeText(context.case.service_type)}</td></tr>
      <tr><td class="label">Referred By</td><td>${escapeText(context.case.referred_by)}</td></tr>
      <tr><td class="label">Case Date</td><td>${escapeText(context.case.created_at)}</td></tr>
    </table>

    <h2>${singleReportOnly ? 'Report' : 'Primary Report'}</h2>
    <div class="report-item content-block">
      <h3>${escapeText(context.report.type)}</h3>
      <div class="report-content">${reportContent}</div>
      ${context.report.description ? `<p class="meta" style="margin-top:12px;">Notes: ${escapeText(context.report.description)}</p>` : ''}
      ${context.report.image_url ? `
        ${context.report.signed_image_url ? `<a href="${context.report.signed_image_url}" target="_blank" style="color: var(--accent, #3b82f6); display: inline-block; margin-top:12px;">View Attached Image</a>` : ''}
        <img src="${escapeText(context.report.image_url)}" alt="Report Image" style="max-width:100%; margin-top:16px; border-radius:4px; border:1px solid var(--border-color);" />
      ` : ''}
      <p class="meta" style="margin-top:12px;">Logged: ${escapeText(context.report.created_at)}</p>
    </div>

    ${!singleReportOnly && context.allReports.filter((r: any) => r.id !== context.report.id).length > 0 ? `
      <h2>Additional Reports</h2>
      ${context.allReports.filter((r: any) => r.id !== context.report.id).map((report: any) => `
        <div class="report-item content-block">
          <h3>${escapeText(report.type)}</h3>
          <div class="report-content">${renderReportContent(report.content)}</div>
          ${report.description ? `<p class="meta" style="margin-top:12px;">Notes: ${escapeText(report.description)}</p>` : ''}
          ${report.signed_image_url ? `<a href="${report.signed_image_url}" target="_blank" style="color: var(--accent, #3b82f6); display: inline-block; margin-top:12px;">View Attached Image</a>` : ''}
          <p class="meta" style="margin-top:12px;">Logged: ${escapeText(report.created_at)}</p>
        </div>
      `).join('')}
    ` : ''}

    ${!singleReportOnly && context.documents.length > 0 ? `
      <h2>Attached Documents</h2>
      <table>
        ${context.documents.map((doc: any) => `
        <tr>
          <td class="label">${doc.signed_url ? `<a href="${doc.signed_url}" target="_blank" style="color: var(--accent, #3b82f6);">${escapeText(doc.file_name)}</a>` : escapeText(doc.file_name)}</td>
          <td>${escapeText(doc.notes)} <br/><span class="meta">${escapeText(doc.created_at)}</span></td>
        </tr>
        `).join('')}
      </table>
    ` : ''}

    ${context.doctor ? `
    <div class="signature">
      <strong>${escapeText(context.doctor.name)}</strong><br/>
      <span class="meta">${escapeText(context.doctor.email)}</span>
    </div>
    ` : ''}
  </body>
</html>`;
}


// ─────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatDateTime(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr as any);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const loadReportContextService = async (
  env: Env,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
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

    const reportData = await db.query.caseReports.findFirst({
      where: and(
        eq(caseReports.id, reportId),
        eq(caseReports.caseId, caseId)
      ),
      with: {
        case: {
          with: {
            patient: true
          }
        }
      }
    });

    if (!reportData || reportData.case?.organizationId !== profile.organizationId) {
      return { error: "Report not found", status: 404 };
    }

    const caseData = reportData.case;
    const patientData: any = caseData?.patient;

    if (!patientData) {
      return { error: "Patient not found", status: 404 };
    }

    const mappedPatient = {
      ...patientData,
      age: patientData.age || `${patientData.ageYears ?? ""}y ${patientData.ageMonths ?? ""}m`.trim(),
      address: patientData.address || [patientData.addressLine1, patientData.city, patientData.pincode].filter(Boolean).join(", "),
      guardian_name: patientData.guardianName
    };

    const doctorProfile = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { username: true }
    });

    const doctorName = doctorProfile
      ? `${doctorProfile.username || ""} ${""}`.trim() || "Doctor"
      : "Doctor";

    const allReportsData = await db.query.caseReports.findMany({
      where: eq(caseReports.caseId, caseId),
      orderBy: [sql`${caseReports.createdAt} DESC`]
    });

    const documentsData = await db.query.reportAttachments.findMany({
      where: eq(reportAttachments.caseId, caseId),
      orderBy: [sql`${reportAttachments.createdAt} DESC`]
    });

    const context = {
      generatedAt: formatDateTime(new Date()),
      report: {
        id:         reportData.id,
        type:       reportData.type,
        content:    reportData.content,
        created_at: formatDateTime(reportData.createdAt ?? null),
      },
      allReports: allReportsData.map((r: any) => ({
        ...r,
        created_at: formatDateTime(r.createdAt ?? null),
        image_url: r.imageUrl
      })),
      documents:  documentsData.map((d: any) => ({
        ...d,
        created_at: formatDateTime(d.createdAt ?? null),
        file_name: d.fileName,
        file_url: d.fileUrl
      })),
      case: {
        id:           caseData.caseNumber,
        service_type: caseData.serviceType,
        referred_by:  caseData.referredBy,
        created_at:   formatDateTime(caseData.createdAt ?? null),
      },
      patient: mappedPatient,
      doctor: {
        name:  doctorName,
        email: userEmail,
      },
    };

    return { data: context };
  } catch (err) {
    captureServiceError(err, "loadReportContextService");
    return { error: "An unexpected error occurred while loading report context", status: 500 };
  }
};

export const exportReportPdfService = async (
  env: Env,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<{ html: string; filename: string }>> => {
  const result = await loadReportContextService(env, userId, userEmail, caseId, reportId);
  if (result.error) return { error: result.error, status: result.status };

  const context = result.data;
  
  try {
    const html = generateHtmlTemplate(context, false); // PDF shows all reports
    const filename = `report-${context.patient.name}-${context.report.id}.pdf`;
    return { data: { html, filename } };
  } catch (templateError: any) {
    captureServiceError(templateError, "exportReportPdfService", {
      error: templateError.message,
      stack: templateError.stack,
      caseId,
      reportId,
      contextKeys: Object.keys(context).join(", ")
    });
    return { error: "Failed to generate report template", status: 500 };
  }
};

export const exportReportHtmlService = async (
  env: Env,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<{ html: string }>> => {
  const result = await loadReportContextService(env, userId, userEmail, caseId, reportId);
  if (result.error) return { error: result.error, status: result.status };

  const context = result.data;
  
  try {
    const html = generateHtmlTemplate(context, true); // HTML preview shows only the specific report
    return { data: { html } };
  } catch (templateError: any) {
    captureServiceError(templateError, "exportReportHtmlService", {
      error: templateError.message,
      stack: templateError.stack,
      caseId,
      reportId,
      contextKeys: Object.keys(context).join(", ")
    });
    return { error: "Failed to generate report template", status: 500 };
  }
};

export const emailReportService = async (
  env: Env,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
  toEmail: string,
  selectedReportIds?: string[], // Optional: specific reports to include
  includeSignedUrls?: boolean, // Optional: generate signed URLs for images
): Promise<ServiceResult<{ message: string }>> => {
  const result = await loadReportContextService(env, userId, userEmail, caseId, reportId);
  if (result.error) return { error: result.error, status: result.status };

  const context = result.data;
  
  // Filter reports if specific IDs provided
  if (selectedReportIds && selectedReportIds.length > 0) {
    // Filter allReports
    context.allReports = context.allReports.filter((r: any) => 
      selectedReportIds.includes(r.id)
    );
    
    // If the primary report is not in selected IDs, use the first selected report as primary
    if (!selectedReportIds.includes(context.report.id) && context.allReports.length > 0) {
      context.report = context.allReports[0];
    }
  }

  const attachments: any[] = [];

  // Process documents with signed URLs FIRST (before generating HTML)
  if (context.documents && Array.isArray(context.documents)) {
    for (const doc of context.documents.filter((d: any) => d.file_url)) {
      if (includeSignedUrls) {
        // Generate signed URL for the document
        const signedUrlResult = await getSignedUrlHandlerService(env, doc.file_url);
        if (signedUrlResult.data?.signedUrl) {
          doc.signed_url = signedUrlResult.data.signedUrl;
        }
      }
      attachments.push({ filename: doc.file_name || "attachment", path: doc.file_url });
    }
  }

  // Process report images with signed URLs FIRST (before generating HTML)
  // Also include primary report image
  const reportsWithImages = [
    ...(context.report?.image_url ? [context.report] : []),
    ...(context.allReports || []).filter((r: any) => r.image_url && r.id !== context.report?.id)
  ];
  
  for (const report of reportsWithImages) {
    if (includeSignedUrls && report.image_url) {
      // Generate signed URL for the report image
      const signedUrlResult = await getSignedUrlHandlerService(env, report.image_url);
      if (signedUrlResult.data?.signedUrl) {
        report.signed_image_url = signedUrlResult.data.signedUrl;
      }
    }
    if (report.image_url) {
      attachments.push({ filename: `report-${report.id}.jpg`, path: report.image_url });
    }
  }
  
  // NOW generate HTML after signed URLs are attached to the objects
  const html    = generateHtmlTemplate(context);
  const subject = `Diagnostic Report for ${context.patient.name}`;

  await sendMail(env, toEmail, subject, html, attachments);

  return { data: { message: "Email sent successfully with attachments" } };
};

export const printPatientReportService = async (
  env: Env,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<{ html: string }>> => {
  try {
    const db = getDrizzle(env);
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, username: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 430 };
    }

    const reportData = await db.query.caseReports.findFirst({
      where: and(
        eq(caseReports.id, reportId),
        eq(caseReports.caseId, caseId)
      ),
      with: {
        case: {
          with: {
            patient: true
          }
        }
      }
    });

    if (!reportData || reportData.case?.organizationId !== profileData.organizationId) {
      return { error: "Report not found", status: 404 };
    }

    const caseData = reportData.case;
    const patientData: any = caseData?.patient;

    if (!patientData) {
      return { error: "Patient not found", status: 404 };
    }

    const mappedPatient = {
      ...patientData,
      age: patientData.age || `${patientData.ageYears ?? ""}y ${patientData.ageMonths ?? ""}m`.trim(),
      address: patientData.address || [patientData.addressLine1, patientData.city, patientData.pincode].filter(Boolean).join(", "),
      guardian_name: patientData.guardianName
    };

    const doctorName = `${profileData.username || ""} ${""}`.trim() || "Doctor";

    const allReportsData = await db.query.caseReports.findMany({
      where: eq(caseReports.caseId, caseId),
      orderBy: [sql`${caseReports.createdAt} DESC`]
    });

    const documentsData = await db.query.reportAttachments.findMany({
      where: eq(reportAttachments.caseId, caseId),
      orderBy: [sql`${reportAttachments.createdAt} DESC`]
    });

    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, profileData.organizationId),
      columns: { name: true }
    });

    const html = generateHtml("patient-report-print.hbs", {
      generatedAt:      formatDateTime(new Date()),
      organizationName: org?.name || undefined,
      patient:          mappedPatient,
      documents:        documentsData.map((d: any) => ({ ...d, created_at: formatDateTime(d.createdAt ?? null), file_name: d.fileName })),
      allReports:       allReportsData.map((r: any) => ({ ...r, created_at: formatDateTime(r.createdAt ?? null), image_url: r.imageUrl })),
      case: {
        id:           caseData.caseNumber,
        service_type: caseData.serviceType,
        referred_by:  caseData.referredBy,
        created_at:   formatDateTime(caseData.createdAt ?? null),
      },
      report: {
        id:          reportData.id,
        type:        reportData.type,
        content:     reportData.content,
        description: reportData.description,
        image_url:   reportData.imageUrl,
        created_at:  formatDateTime(reportData.createdAt ?? null),
      },
      doctor: { name: doctorName, email: userEmail },
    });

    return { data: { html } };
  } catch (err) {
    captureServiceError(err, "printPatientReportService");
    return { error: "An unexpected error occurred while printing patient report", status: 500 };
  }
};


export const updateReportImageService = async (
  env: Env,
  userId: string,
  caseId: string,
  reportId: string,
  imageUrl: string,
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

    const existingCase = await db.query.cases.findFirst({
      where: and(
        eq(casesSchema.id, caseId),
        eq(casesSchema.organizationId, profile.organizationId)
      ),
      columns: { id: true }
    });

    if (!existingCase) {
      return { error: "Report not found", status: 404 };
    }

    const [updated] = await db
      .update(caseReports)
      .set({ imageUrl, updatedAt: new Date() })
      .where(and(
        eq(caseReports.id, reportId),
        eq(caseReports.caseId, caseId)
      ))
      .returning();

    const mapped = {
      ...updated,
      case_id: updated.caseId,
      image_url: updated.imageUrl,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt
    };

    return { data: { message: "Report image updated successfully", report: mapped } };
  } catch (err) {
    captureServiceError(err, "updateReportImageService");
    return { error: "An unexpected error occurred while updating report image", status: 500 };
  }
};

export const updateReportDescriptionService = async (
  env: Env,
  userId: string,
  caseId: string,
  reportId: string,
  description: string,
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

    const existingCase = await db.query.cases.findFirst({
      where: and(
        eq(casesSchema.id, caseId),
        eq(casesSchema.organizationId, profile.organizationId)
      ),
      columns: { id: true }
    });

    if (!existingCase) {
      return { error: "Report not found", status: 404 };
    }

    const [updated] = await db
      .update(caseReports)
      .set({ description, updatedAt: new Date() })
      .where(and(
        eq(caseReports.id, reportId),
        eq(caseReports.caseId, caseId)
      ))
      .returning();

    const mapped = {
      ...updated,
      case_id: updated.caseId,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt
    };

    return { data: { message: "Report description updated successfully", report: mapped } };
  } catch (err) {
    captureServiceError(err, "updateReportDescriptionService");
    return { error: "An unexpected error occurred while updating report description", status: 500 };
  }
};

export const exportFormFService = async (
  env: Env,
  userId: string,
  caseId: string,
): Promise<ServiceResult<{ html: string }>> => {
  try {
    const db = getDrizzle(env);
      const profileData = await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: { organizationId: true, username: true }
      });

      if (!profileData?.organizationId) {
        if (process.env.NODE_ENV !== "production") console.debug("[Form F]", "Organization not found");
        return { error: "Organization not found", status: 403 };
      }

      const caseData = await db.query.cases.findFirst({
        where: and(
          eq(casesSchema.id, caseId),
          eq(casesSchema.organizationId, profileData.organizationId)
        )
      });

      if (!caseData) {
        if (process.env.NODE_ENV !== "production") console.debug("[Form F]", "Case not found");
        return { error: "Case not found", status: 404 };
      }

      const patientData = await db.query.patients.findFirst({
        where: eq(patients.id, caseData.patientId!)
      });

      if (!patientData) {
        if (process.env.NODE_ENV !== "production") console.debug("[Form F]", "Patient not found");
        return { error: "Patient not found", status: 404 };
      }

      const orgData = await db.query.organizations.findFirst({
        where: eq(organizations.id, profileData.organizationId)
      });

      const formFConfig = (orgData as any)?.formFConfig ?? {};
      const defaultDoctorId = formFConfig?.default_doctor_id;
      let doctorProfile: any = profileData;

      if (defaultDoctorId && defaultDoctorId !== userId) {
        const docProfile = await db.query.users.findFirst({
          where: and(
            eq(users.id, defaultDoctorId),
            eq(users.organizationId, profileData.organizationId)
          )
        });
        if (docProfile) doctorProfile = docProfile;
      }

      const formImageUrl = (orgData as any)?.formFImageUrl || "https://objectstorage.ap-mumbai-1.oraclecloud.com/n/bmuzdalqtcix/b/UltraCare-assets/o/formg2020.jpg";

      const mappedCase = {
        ...caseData,
        case_number: caseData.caseNumber,
        organization_id: caseData.organizationId,
        service_type: caseData.serviceType,
        referred_by: caseData.referredBy,
        created_at: caseData.createdAt,
        patient_id: caseData.patientId
      };

      const mappedPatient = {
        ...patientData,
        age_years: patientData.ageYears,
        age_months: patientData.ageMonths,
        address_line_1: patientData.addressLine1,
        guardian_name: patientData.guardianName,
        pregnancy_weeks: (patientData.medicalHistory as any)?.pregnancyWeeks,
        pregnancy_days: (patientData.medicalHistory as any)?.pregnancyDays,
        number_of_boys: (patientData.medicalHistory as any)?.numberOfBoys,
        number_of_girls: (patientData.medicalHistory as any)?.numberOfGirls
      };

      const mappedOrg = orgData ? {
        ...orgData,
        registration_number: orgData.registrationNumber,
        form_f_image_url: (orgData as any).formFImageUrl,
        form_f_config: (orgData as any).formFConfig
      } : {};

      const mappedDoctor = {
        first_name: doctorProfile.firstName,
        last_name: doctorProfile.lastName
      };

      const html = await generateFormFFromCase(
        mappedCase,
        mappedPatient,
        mappedOrg,
        mappedDoctor,
        formImageUrl,
        formFConfig,
      );

      await db
        .update(casesSchema)
        .set({
          formFGenerated: true,
          formFGeneratedAt: new Date(),
          formFGeneratedBy: userId
        })
        .where(eq(casesSchema.id, caseId));

    return { data: { html } };
  } catch (err) {
    captureServiceError(err, "exportFormFService");
    return { error: "An unexpected error occurred while exporting Form F", status: 500 };
  }
};
