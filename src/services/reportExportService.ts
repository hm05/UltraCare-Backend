import { sendMail } from "../utils/mailer";
import { captureServiceError } from "../utils/sentry";
import { generateHtml } from "../utils/pdfExport";
import { generateFormFFromCase } from "../utils/formFGenerator";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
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

function generateHtmlTemplate(context: any): string {
  // Null-safe: report content and description are nullable in the DB.
  // Passing null to .replace() throws "Cannot read properties of null".
  const escapeHtml = (text: string | null | undefined): string => {
    if (text == null) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Diagnostic Report - ${escapeHtml(context.patient.name)}</title>
    <style>
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        margin: 40px auto;
        max-width: 800px;
        color: #000;
        line-height: 1.5;
      }
      .header {
        border-bottom: 2px solid #000;
        padding-bottom: 20px;
        margin-bottom: 30px;
      }
      h1 { margin: 0 0 4px; font-size: 28px; font-weight: 700; color: #000; }
      .meta { font-size: 14px; color: #333; margin: 0; }
      h2 { margin: 24px 0 12px; font-size: 18px; color: #000; border-bottom: 1px solid #000; padding-bottom: 6px; }
      h3 { margin: 16px 0 8px; font-size: 16px; color: #000; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 15px; }
      td { padding: 8px 12px; vertical-align: top; border-bottom: 1px solid #000; color: #000; }
      .label { font-weight: 700; width: 35%; color: #333; }
      .content-block { padding: 16px; margin-bottom: 16px; border: 1px solid #000; }
      .report-item { margin-bottom: 20px; }
      .signature { margin-top: 60px; padding-top: 20px; border-top: 1px dashed #000; display: inline-block; min-width: 250px; }
      @media print {
        body { margin: 0; padding: 20px; background: #fff; }
        .content-block { border: 1px solid #000; }
      }
    </style>
  </head>
  <body>
    <div class="header">
      <h1>Diagnostic Report</h1>
      <p class="meta">Generated: ${escapeHtml(context.generatedAt)}</p>
    </div>

    <h2>Patient Information</h2>
    <table>
      <tr><td class="label">Name</td><td>${escapeHtml(context.patient.name)}</td></tr>
      <tr><td class="label">Age</td><td>${escapeHtml(context.patient.age)}</td></tr>
      <tr><td class="label">Address</td><td>${escapeHtml(context.patient.address)}</td></tr>
      <tr><td class="label">Guardian</td><td>${escapeHtml(context.patient.guardian_name)}</td></tr>
      <tr><td class="label">Phone</td><td>${escapeHtml(context.patient.phone)}</td></tr>
    </table>

    <h2>Case Details</h2>
    <table>
      <tr><td class="label">Case Number</td><td>${escapeHtml(context.case.id)}</td></tr>
      <tr><td class="label">Service Type</td><td>${escapeHtml(context.case.service_type)}</td></tr>
      <tr><td class="label">Referred By</td><td>${escapeHtml(context.case.referred_by)}</td></tr>
      <tr><td class="label">Case Date</td><td>${escapeHtml(context.case.created_at)}</td></tr>
    </table>

    <h2>Primary Report</h2>
    <div class="report-item content-block">
      <h3>${escapeHtml(context.report.type)}</h3>
      <div style="white-space: pre-wrap;">${escapeHtml(context.report.content)}</div>
      ${context.report.description ? `<p class="meta" style="margin-top:12px;">Notes: ${escapeHtml(context.report.description)}</p>` : ''}
      ${context.report.image_url ? `<img src="${escapeHtml(context.report.image_url)}" alt="Report Image" style="max-width:100%; margin-top:16px; border-radius:4px; border:1px solid #e5e7eb;" />` : ''}
      <p class="meta" style="margin-top:12px;">Logged: ${escapeHtml(context.report.created_at)}</p>
    </div>

    ${context.allReports.length > 0 ? `
      <h2>Additional Reports</h2>
      ${context.allReports.map((report: any) => `
        <div class="report-item content-block">
          <h3>${escapeHtml(report.type)}</h3>
          <div style="white-space: pre-wrap;">${escapeHtml(report.content)}</div>
          ${report.description ? `<p class="meta" style="margin-top:12px;">Notes: ${escapeHtml(report.description)}</p>` : ''}
          <p class="meta" style="margin-top:12px;">Logged: ${escapeHtml(report.created_at)}</p>
        </div>
      `).join('')}
    ` : ''}

    ${context.documents.length > 0 ? `
      <h2>Attached Documents</h2>
      <table>
        ${context.documents.map((doc: any) => `
        <tr>
          <td class="label">${escapeHtml(doc.file_name)}</td>
          <td>${escapeHtml(doc.notes)} <br/><span class="meta">${escapeHtml(doc.created_at)}</span></td>
        </tr>
        `).join('')}
      </table>
    ` : ''}

    ${context.doctor ? `
    <div class="signature">
      <strong>${escapeHtml(context.doctor.name)}</strong><br/>
      <span class="meta">${escapeHtml(context.doctor.email)}</span>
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
    const html = generateHtmlTemplate(context);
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

export const emailReportService = async (
  env: Env,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
  toEmail: string,
): Promise<ServiceResult<{ message: string }>> => {
  const result = await loadReportContextService(env, userId, userEmail, caseId, reportId);
  if (result.error) return { error: result.error, status: result.status };

  const context = result.data;
  const html    = generateHtmlTemplate(context);
  const subject = `Diagnostic Report for ${context.patient.name}`;

  const attachments: any[] = [];

  if (context.documents && Array.isArray(context.documents)) {
    context.documents.filter((d: any) => d.file_url).forEach((d: any) => {
      attachments.push({ filename: d.file_name || "attachment", path: d.file_url });
    });
  }

  if (context.allReports && Array.isArray(context.allReports)) {
    context.allReports.filter((r: any) => r.image_url).forEach((r: any) => {
      attachments.push({ filename: `report-${r.id}.jpg`, path: r.image_url });
    });
  }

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
