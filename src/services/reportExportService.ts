import type { SupabaseClient } from "@supabase/supabase-js";
import { sendMail } from "../utils/mailer";
import { captureServiceError } from "../utils/sentry";
import { generateHtml } from "../utils/pdfExport";
import { generateFormFFromCase } from "../utils/formFGenerator";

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

function generateMarkdownTemplate(context: any): string {
  const escapeMd = (text: string | null | undefined): string => {
    if (text == null) return '';
    return text.replace(/[\\`*_{}[\]()#+\-.!|]/g, '\\$&');
  };
  
  return `# Diagnostic Report - ${escapeMd(context.patient.name)}
Generated: ${escapeMd(context.generatedAt)}

## Patient Information
- **Name**: ${escapeMd(context.patient.name)}
- **Age**: ${escapeMd(context.patient.age)}
- **Address**: ${escapeMd(context.patient.address)}
- **Guardian**: ${escapeMd(context.patient.guardian_name)}
- **Phone**: ${escapeMd(context.patient.phone)}

## Case Details
- **Case Number**: ${escapeMd(context.case.id)}
- **Service Type**: ${escapeMd(context.case.service_type)}
- **Referred By**: ${escapeMd(context.case.referred_by)}
- **Case Date**: ${escapeMd(context.case.created_at)}

## Primary Report: ${escapeMd(context.report.type)}
${escapeMd(context.report.content)}
*Logged: ${escapeMd(context.report.created_at)}*

${context.allReports.length > 0 ? `
## Additional Reports
${context.allReports.map((report: any) => `
### ${escapeMd(report.type)}
${escapeMd(report.content)}
*Logged: ${escapeMd(report.created_at)}*
`).join('')}
` : ''}

${context.documents.length > 0 ? `
## Documents
${context.documents.map((doc: any) => `- **${escapeMd(doc.file_name)}**: ${escapeMd(doc.notes)} (*${escapeMd(doc.created_at)}*)`).join('\n')}
` : ''}

${context.doctor ? `
---
**Doctor Setup**
${escapeMd(context.doctor.name)} (${escapeMd(context.doctor.email)})
` : ''}
`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString("en-US", {
    year: "numeric", month: "long", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const loadReportContextService = async (
  supabase: SupabaseClient,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<any>> => {
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "Organization not found", status: 403 };
  }

  const { data, error } = await supabase
    .from("case_reports")
    .select(`
      id,
      type,
      content,
      created_at,
      case:cases!inner(
        id,
        case_number,
        organization_id,
        service_type,
        referred_by,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id,
          name,
          age_years,
          age_months,
          address_line_1,
          city,
          pincode,
          guardian_name,
          phone
        )
      )
    `)
    .eq("id", reportId)
    .eq("case_id", caseId)
    .single();

  const rawCase: any = data?.case;
  if (rawCase && !Array.isArray(rawCase) && rawCase.organization_id !== profile.organization_id) {
    return { error: "Report not found", status: 404 };
  }

  if (error || !data || !data.case) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("loadReportContext error:", {
        error: error?.message,
        errorDetails: error,
        dataExists: !!data,
        caseExists: !!data?.case
      });
    }
    return { error: error?.message ?? "Report not found", status: 404 };
  }

  const caseData: any = Array.isArray(data.case) ? data.case[0] : data.case;
  const patientData: any = caseData?.patient
    ? (Array.isArray(caseData.patient) ? caseData.patient[0] : caseData.patient)
    : null;

  if (!patientData) {
    return { error: "Patient not found", status: 404 };
  }

  patientData.age     = patientData.age     || `${patientData.age_years ?? ""}y ${patientData.age_months ?? ""}m`.trim();
  patientData.address = patientData.address || [patientData.address_line_1, patientData.city, patientData.pincode].filter(Boolean).join(", ");

  const { data: doctorProfile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", userId)
    .maybeSingle();

  const doctorName = doctorProfile
    ? `${doctorProfile.first_name || ""} ${doctorProfile.last_name || ""}`.trim() || "Doctor"
    : "Doctor";

  const { data: allReports } = await supabase
    .from("case_reports")
    .select("id, type, content, description, image_url, created_at")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  const { data: documents } = await supabase
    .from("report_documents")
    .select("id, file_url, file_name, file_type, notes, created_at")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  const context = {
    generatedAt: formatDateTime(new Date().toISOString()),
    report: {
      id:         data.id,
      type:       data.type,
      content:    data.content,
      created_at: formatDateTime(data.created_at),
    },
    allReports: (allReports || []).map(r => ({ ...r, created_at: formatDateTime(r.created_at) })),
    documents:  (documents  || []).map(d => ({ ...d, created_at: formatDateTime(d.created_at) })),
    case: {
      id:           caseData.case_number,
      service_type: caseData.service_type,
      referred_by:  caseData.referred_by,
      created_at:   formatDateTime(caseData.created_at),
    },
    patient: patientData,
    doctor: {
      name:  doctorName,
      email: userEmail,
    },
  };

  return { data: context };
};

export const exportReportHtmlService = async (
  supabase: SupabaseClient,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<{ html: string; filename: string }>> => {
  const result = await loadReportContextService(supabase, userId, userEmail, caseId, reportId);
  if (result.error) return { error: result.error, status: result.status };

  const context = result.data;
  
  try {
    const html = generateHtmlTemplate(context);
    const filename = `report-${context.patient.name}-${context.report.id}.html`;
    return { data: { html, filename } };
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

export const exportReportMarkdownService = async (
  supabase: SupabaseClient,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<{ md: string; filename: string }>> => {
  const result = await loadReportContextService(supabase, userId, userEmail, caseId, reportId);
  if (result.error) return { error: result.error, status: result.status };

  const context  = result.data;
  const md       = generateMarkdownTemplate(context);
  const filename = `report-${context.patient.name}-${context.report.id}.md`;

  return { data: { md, filename } };
};

export const emailReportService = async (
  supabase: SupabaseClient,
  env: any,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
  toEmail: string,
): Promise<ServiceResult<{ message: string }>> => {
  const result = await loadReportContextService(supabase, userId, userEmail, caseId, reportId);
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

  await sendMail(env, toEmail, subject, html, attachments, {
    region:    env.OCI_REGION,
    namespace: env.OCI_NAMESPACE,
  });

  return { data: { message: "Email sent successfully with attachments" } };
};

export const printPatientReportService = async (
  supabase: SupabaseClient,
  userId: string,
  userEmail: string,
  caseId: string,
  reportId: string,
): Promise<ServiceResult<{ html: string }>> => {
  const { data: orgProfile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!orgProfile?.organization_id) {
    return { error: "Organization not found", status: 403 };
  }

  const { data, error } = await supabase
    .from("case_reports")
    .select(`
      id,
      type,
      content,
      description,
      image_url,
      created_at,
      case:cases!inner(
        id,
        case_number,
        organization_id,
        service_type,
        referred_by,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id,
          name,
          age_years,
          age_months,
          address_line_1,
          city,
          pincode,
          guardian_name,
          phone
        )
      )
    `)
    .eq("id", reportId)
    .eq("case_id", caseId)
    .single();

  const rawCase: any = data?.case;
  if (rawCase && !Array.isArray(rawCase) && rawCase.organization_id !== orgProfile.organization_id) {
    return { error: "Report not found", status: 404 };
  }

  if (error || !data || !data.case) {
    return { error: error?.message ?? "Report not found", status: 404 };
  }

  const caseData: any = Array.isArray(data.case) ? data.case[0] : data.case;
  const patientData: any = caseData?.patient
    ? (Array.isArray(caseData.patient) ? caseData.patient[0] : caseData.patient)
    : null;

  if (!patientData) {
    return { error: "Patient not found", status: 404 };
  }

  patientData.age     = patientData.age     || `${patientData.age_years ?? ""}y ${patientData.age_months ?? ""}m`.trim();
  patientData.address = patientData.address || [patientData.address_line_1, patientData.city, patientData.pincode].filter(Boolean).join(", ");

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, organization_id")
    .eq("id", userId)
    .maybeSingle();

  const doctorName = profile
    ? `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || "Doctor"
    : "Doctor";

  const { data: allReports } = await supabase
    .from("case_reports")
    .select("id, type, content, description, image_url, created_at")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  const { data: documents } = await supabase
    .from("report_documents")
    .select("id, file_url, file_name, file_type, notes, created_at")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  const { data: org } = profile?.organization_id
    ? await supabase
        .from("organizations")
        .select("name")
        .eq("id", profile.organization_id)
        .maybeSingle()
    : { data: null };

  const html = generateHtml("patient-report-print.hbs", {
    generatedAt:      formatDateTime(new Date().toISOString()),
    organizationName: org?.name || undefined,
    patient:          patientData,
    documents:        (documents  || []).map(d => ({ ...d, created_at: formatDateTime(d.created_at) })),
    allReports:       (allReports || []).map(r => ({ ...r, created_at: formatDateTime(r.created_at) })),
    case: {
      id:           caseData.case_number,
      service_type: caseData.service_type,
      referred_by:  caseData.referred_by,
      created_at:   formatDateTime(caseData.created_at),
    },
    report: {
      id:          data.id,
      type:        data.type,
      content:     data.content,
      description: data.description,
      image_url:   data.image_url,
      created_at:  formatDateTime(data.created_at),
    },
    doctor: profile
      ? { name: doctorName, email: userEmail }
      : undefined,
  });

  return { data: { html } };
};

export const updateReportImageService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  reportId: string,
  imageUrl: string,
): Promise<ServiceResult<any>> => {
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "Organization not found", status: 403 };
  }

  const { data: existingCase } = await supabase
    .from("cases")
    .select("id")
    .eq("id", caseId)
    .eq("organization_id", profile.organization_id)
    .single();

  if (!existingCase) {
    return { error: "Report not found", status: 404 };
  }

  const { data, error } = await supabase
    .from("case_reports")
    .update({ image_url: imageUrl, updated_at: new Date().toISOString() })
    .eq("id", reportId)
    .eq("case_id", caseId)
    .select()
    .single();

  if (error) {
    return { error: error.message ?? "Unable to update report image", status: 500 };
  }

  return { data: { message: "Report image updated successfully", report: data } };
};

export const updateReportDescriptionService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  reportId: string,
  description: string,
): Promise<ServiceResult<any>> => {
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "Organization not found", status: 403 };
  }

  const { data: existingCase } = await supabase
    .from("cases")
    .select("id")
    .eq("id", caseId)
    .eq("organization_id", profile.organization_id)
    .single();

  if (!existingCase) {
    return { error: "Report not found", status: 404 };
  }

  const { data, error } = await supabase
    .from("case_reports")
    .update({ description, updated_at: new Date().toISOString() })
    .eq("id", reportId)
    .eq("case_id", caseId)
    .select()
    .single();

  if (error) {
    return { error: error.message ?? "Unable to update report description", status: 500 };
  }

  return { data: { message: "Report description updated successfully", report: data } };
};

export const exportFormFService = async (
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
): Promise<ServiceResult<{ html: string }>> => {
  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "Handler called");
  }

  const { data: orgProfile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!orgProfile?.organization_id) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[Form F]", "Organization not found");
    }
    return { error: "Organization not found", status: 403 };
  }

  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "Organization found, fetching case");
  }

  const { data: caseData, error: caseError } = await supabase
    .from("cases")
    .select(`
      id,
      case_number,
      organization_id,
      service_type,
      referred_by,
      created_at,
      patient_id
    `)
    .eq("id", caseId)
    .eq("organization_id", orgProfile.organization_id)
    .single();

  if (caseError || !caseData) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[Form F]", "Case not found");
    }
    return { error: "Case not found", status: 404 };
  }

  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "Case found, fetching patient");
  }

  const { data: patientData, error: patientError } = await supabase
    .from("patients")
    .select(`
      id,
      name,
      age_years,
      age_months,
      address_line_1,
      area,
      city,
      pincode,
      guardian_name,
      phone,
      lmp,
      pregnancy_weeks,
      pregnancy_days,
      number_of_boys,
      number_of_girls
    `)
    .eq("id", caseData.patient_id)
    .single();

  if (patientError || !patientData) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[Form F]", "Patient not found");
    }
    return { error: "Patient not found", status: 404 };
  }

  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "Patient found, fetching organization");
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("name, registration_number, address, city, phone, form_f_image_url, form_f_config")
    .eq("id", orgProfile.organization_id)
    .single();

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", userId)
    .single();

  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "Generating HTML");
  }

  const defaultFormImageUrl = "https://objectstorage.ap-mumbai-1.oraclecloud.com/n/bmuzdalqtcix/b/UltraCare-assets/o/formg2020.jpg";
  const formImageUrl = (org as any)?.form_f_image_url || defaultFormImageUrl;
  const formFConfig  = (org as any)?.form_f_config ?? {};

  let doctorProfile = profile;
  const defaultDoctorId = formFConfig?.default_doctor_id;
  if (defaultDoctorId && defaultDoctorId !== userId) {
    const { data: docProfile } = await supabase
      .from("profiles")
      .select("first_name, last_name")
      .eq("id", defaultDoctorId)
      .eq("organization_id", orgProfile.organization_id)
      .maybeSingle();
    if (docProfile) doctorProfile = docProfile;
  }

  const html = await generateFormFFromCase(
    caseData,
    patientData,
    org || {},
    doctorProfile || {},
    formImageUrl,
    formFConfig,
  );

  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "HTML generated, length:", html.length);
  }

  // Mark Form F as generated
  await supabase
    .from("cases")
    .update({
      form_f_generated:    true,
      form_f_generated_at: new Date().toISOString(),
      form_f_generated_by: userId,
    })
    .eq("id", caseId);

  if (process.env.NODE_ENV !== "production") {
    console.debug("[Form F]", "Success, returning HTML");
  }

  return { data: { html } };
};
