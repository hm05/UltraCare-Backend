import type { Context } from "hono";
import Handlebars from "handlebars";
import type { AppBindings } from "../types/app";
import { getSupabase, getSupabaseAdmin } from "../db";
import { sendMail } from "../utils/mailer";

type AppContext = Context<AppBindings>;

const htmlTemplateSource = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Diagnostic Report - {{patient.name}}</title>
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
      <p class="meta">Generated: {{generatedAt}}</p>
    </div>

    <h2>Patient Information</h2>
    <table>
      <tr><td class="label">Name</td><td>{{patient.name}}</td></tr>
      <tr><td class="label">Age</td><td>{{patient.age}}</td></tr>
      <tr><td class="label">Address</td><td>{{patient.address}}</td></tr>
      <tr><td class="label">Guardian</td><td>{{patient.guardian_name}}</td></tr>
      <tr><td class="label">Phone</td><td>{{patient.phone}}</td></tr>
    </table>

    <h2>Case Details</h2>
    <table>
      <tr><td class="label">Case Number</td><td>{{case.id}}</td></tr>
      <tr><td class="label">Service Type</td><td>{{case.service_type}}</td></tr>
      <tr><td class="label">Referred By</td><td>{{case.referred_by}}</td></tr>
      <tr><td class="label">Case Date</td><td>{{case.created_at}}</td></tr>
    </table>

    <h2>Primary Report</h2>
    <div class="report-item content-block">
      <h3>{{report.type}}</h3>
      <div style="white-space: pre-wrap;">{{report.content}}</div>
      {{#if report.description}}
        <p class="meta" style="margin-top:12px;">Notes: {{report.description}}</p>
      {{/if}}
      {{#if report.image_url}}
        <img src="{{report.image_url}}" alt="Report Image" style="max-width:100%; margin-top:16px; border-radius:4px; border:1px solid #e5e7eb;" />
      {{/if}}
      <p class="meta" style="margin-top:12px;">Logged: {{report.created_at}}</p>
    </div>

    {{#if allReports.length}}
      <h2>Additional Reports</h2>
      {{#each allReports}}
        <div class="report-item content-block">
          <h3>{{type}}</h3>
          <div style="white-space: pre-wrap;">{{content}}</div>
          {{#if description}}
            <p class="meta" style="margin-top:12px;">Notes: {{description}}</p>
          {{/if}}
          <p class="meta" style="margin-top:12px;">Logged: {{created_at}}</p>
        </div>
      {{/each}}
    {{/if}}

    {{#if documents.length}}
      <h2>Attached Documents</h2>
      <table>
        {{#each documents}}
        <tr>
          <td class="label">{{file_name}}</td>
          <td>{{notes}} <br/><span class="meta">{{created_at}}</span></td>
        </tr>
        {{/each}}
      </table>
    {{/if}}

    {{#if doctor}}
    <div class="signature">
      <strong>{{doctor.name}}</strong><br/>
      <span class="meta">{{doctor.email}}</span>
    </div>
    {{/if}}
  </body>
</html>`;

const markdownTemplateSource = `# Diagnostic Report - {{patient.name}}
Generated: {{generatedAt}}

## Patient Information
- **Name**: {{patient.name}}
- **Age**: {{patient.age}}
- **Address**: {{patient.address}}
- **Guardian**: {{patient.guardian_name}}
- **Phone**: {{patient.phone}}

## Case Details
- **Case Number**: {{case.id}}
- **Service Type**: {{case.service_type}}
- **Referred By**: {{case.referred_by}}
- **Case Date**: {{case.created_at}}

## Primary Report: {{report.type}}
{{report.content}}
*Logged: {{report.created_at}}*

{{#if allReports.length}}
## Additional Reports
{{#each allReports}}
### {{type}}
{{content}}
*Logged: {{created_at}}*
{{/each}}
{{/if}}

{{#if documents.length}}
## Documents
{{#each documents}}
- **{{file_name}}**: {{notes}} (*{{created_at}}*)
{{/each}}
{{/if}}

{{#if doctor}}
---
**Doctor Setup**
{{doctor.name}} ({{doctor.email}})
{{/if}}
`;

const htmlTemplate = Handlebars.compile(htmlTemplateSource);
const markdownTemplate = Handlebars.compile(markdownTemplateSource);

async function loadReportContext(c: AppContext) {
  const caseId = c.req.param("caseId");
  const reportId = c.req.param("reportId");

  if (!caseId || !reportId) {
    return {
      context: null,
      errorResponse: c.json({ error: "caseId and reportId are required" }, 400),
    };
  }

  const supabase = getSupabaseAdmin(c.env);
  const user = c.get("user");

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", user.id)
    .single();

  if (!profile?.organization_id) {
    return {
      context: null,
      errorResponse: c.json({ error: "Organization not found" }, 403),
    };
  }

  const { data, error } = await supabase
    .from("case_reports")
    .select(
      `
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
    `,
    )
    .eq("id", reportId)
    .eq("case_id", caseId)
    .single();

  // Supabase post-filtering check due to join table constraints
  const rawCase: any = data?.case;
  if (rawCase && !Array.isArray(rawCase) && rawCase.organization_id !== profile.organization_id) {
    return {
      context: null,
      errorResponse: c.json({ error: "Report not found" }, 404),
    };
  }

  if (error || !data || !data.case) {
    console.error("loadReportContext error:", error);
    return {
      context: null,
      errorResponse: c.json(
        { error: error?.message ?? "Report not found" },
        404,
      ),
    };
  }

  // Supabase returns nested relations as arrays
  const caseData: any = Array.isArray(data.case) ? data.case[0] : data.case;
  const patientData: any = caseData?.patient ? (Array.isArray(caseData.patient) ? caseData.patient[0] : caseData.patient) : null;

  if (!patientData) {
    return {
      context: null,
      errorResponse: c.json({ error: "Patient not found" }, 404),
    };
  }

  // Compute fallback fields for templates
  patientData.age = patientData.age || `${patientData.age_years ?? ""}y ${patientData.age_months ?? ""}m`.trim();
  patientData.address = patientData.address || [patientData.address_line_1, patientData.city, patientData.pincode].filter(Boolean).join(", ");

  const { data: doctorProfile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .maybeSingle();

  const doctorName = doctorProfile
    ? `${doctorProfile.first_name || ''} ${doctorProfile.last_name || ''}`.trim() || "Doctor"
    : "Doctor";

  // Also fetch OTHER reports for the case
  const { data: allReports } = await supabase
    .from("case_reports")
    .select("id, type, content, description, image_url, created_at")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  // Fetch report documents
  const { data: documents } = await supabase
    .from("report_documents")
    .select("id, file_url, file_name, file_type, notes, created_at")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  // Beautified timestamps
  const formatDateTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  const generatedAt = formatDateTime(new Date().toISOString());

  const context = {
    generatedAt,
    report: {
      id: data.id,
      type: data.type,
      content: data.content,
      created_at: formatDateTime(data.created_at),
    },
    allReports: (allReports || []).map(r => ({
      ...r,
      created_at: formatDateTime(r.created_at)
    })),
    documents: (documents || []).map(d => ({
      ...d,
      created_at: formatDateTime(d.created_at)
    })),
    case: {
      id: caseData.case_number,
      service_type: caseData.service_type,
      referred_by: caseData.referred_by,
      created_at: formatDateTime(caseData.created_at),
      // Removed payment info so templates naturally ignore them
    },
    patient: patientData,
    doctor: {
      name: doctorName,
      email: user.email ?? "",
    }
  };

  return { context, errorResponse: null as Response | null };
}

export const exportReportHtmlHandler = async (c: AppContext) => {
  const { context, errorResponse } = await loadReportContext(c);

  if (!context || errorResponse) {
    return errorResponse || c.json({ error: "Unknown error" }, 500);
  }

  const html = htmlTemplate(context);
  const filename = `report-${context.patient.name}-${context.report.id}.html`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
};

export const emailReportHandler = async (c: AppContext) => {
  const { context, errorResponse } = await loadReportContext(c);

  if (!context || errorResponse) {
    return errorResponse || c.json({ error: "Unknown error" }, 500);
  }

  const json = await c.req.json().catch(() => ({}));
  const toEmail = json.email;

  if (!toEmail || typeof toEmail !== 'string') {
    return c.json({ error: "Destination email is required" }, 400);
  }

  const html = htmlTemplate(context);
  const subject = `Diagnostic Report for ${context.patient.name}`;

  const attachments: any[] = [];

  if (context.documents && Array.isArray(context.documents)) {
    context.documents.filter((d: any) => d.file_url).forEach((d: any) => {
      attachments.push({ filename: d.file_name || 'attachment', path: d.file_url });
    });
  }

  if (context.allReports && Array.isArray(context.allReports)) {
    context.allReports.filter((r: any) => r.image_url).forEach((r: any) => {
      attachments.push({ filename: `report-${r.id}.jpg`, path: r.image_url });
    });
  }

  try {
    await sendMail(c.env, toEmail, subject, html, attachments);
    return c.json({ message: "Email sent successfully with attachments" });
  } catch (err: any) {
    console.error("Failed to send email:", err);
    return c.json({ error: "Failed to send email", details: err.message }, 500);
  }
};

export const exportReportMarkdownHandler = async (c: AppContext) => {
  const { context, errorResponse } = await loadReportContext(c);

  if (!context || errorResponse) {
    return errorResponse || c.json({ error: "Unknown error" }, 500);
  }

  const md = markdownTemplate(context);
  const filename = `report-${context.patient.name}-${context.report.id}.md`;

  return new Response(md, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
};

/**
 * Print patient report (returns HTML for printing)
 */
export const printPatientReport = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return c.json({ error: "caseId and reportId are required" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: orgProfile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!orgProfile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Fetch report with case and patient details
    const { data, error } = await supabase
      .from("case_reports")
      .select(
        `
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
      `,
      )
      .eq("id", reportId)
      .eq("case_id", caseId)
      .single();

    const rawCase: any = data?.case;
    if (rawCase && !Array.isArray(rawCase) && rawCase.organization_id !== orgProfile.organization_id) {
      return c.json({ error: "Report not found" }, 404);
    }

    if (error || !data || !data.case) {
      console.error("printPatientReport error:", error);
      return c.json(
        { error: error?.message ?? "Report not found" },
        404,
      );
    }

    // Supabase returns nested relations as arrays, so we need to handle that
    const caseData: any = Array.isArray(data.case) ? data.case[0] : data.case;
    const patientData: any = caseData?.patient ? (Array.isArray(caseData.patient) ? caseData.patient[0] : caseData.patient) : null;

    if (!patientData) {
      return c.json({ error: "Patient not found" }, 404);
    }

    patientData.age = patientData.age || `${patientData.age_years ?? ""}y ${patientData.age_months ?? ""}m`.trim();
    patientData.address = patientData.address || [patientData.address_line_1, patientData.city, patientData.pincode].filter(Boolean).join(", ");

    // Get doctor/organization info
    const { data: profile } = await supabase
      .from("profiles")
      .select("first_name, last_name, organization_id")
      .eq("id", user.id)
      .maybeSingle();

    const doctorName = profile
      ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || "Doctor"
      : "Doctor";

    // Fetch other reports
    const { data: allReports } = await supabase
      .from("case_reports")
      .select("id, type, content, description, image_url, created_at")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    // Fetch documents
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

    const formatDateTime = (dateStr: string) => {
      return new Date(dateStr).toLocaleString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    };

    const generatedAt = formatDateTime(new Date().toISOString());

    // Use the new patient-report-print template
    const { generateHtml } = await import("../utils/pdfExport");
    const html = generateHtml("patient-report-print.hbs", {
      generatedAt,
      organizationName: org?.name || undefined,
      patient: patientData,
      documents: (documents || []).map(d => ({ ...d, created_at: formatDateTime(d.created_at) })),
      allReports: (allReports || []).map(r => ({ ...r, created_at: formatDateTime(r.created_at) })),
      case: {
        id: caseData.case_number,
        service_type: caseData.service_type,
        referred_by: caseData.referred_by,
        created_at: formatDateTime(caseData.created_at),
      },
      report: {
        id: data.id,
        type: data.type,
        content: data.content,
        description: data.description,
        image_url: data.image_url,
        created_at: formatDateTime(data.created_at),
      },
      doctor: profile
        ? { name: doctorName, email: user.email ?? "" }
        : undefined,
    });

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (err) {
    console.error("printPatientReport handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Update report image (for doctors)
 */
export const updateReportImage = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return c.json({ error: "caseId and reportId are required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const imageUrl = json.imageUrl;

    if (!imageUrl || typeof imageUrl !== "string") {
      return c.json({ error: "imageUrl is required" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return c.json({ error: "Report not found" }, 404);
    }

    // Update the report
    const { data, error } = await supabase
      .from("case_reports")
      .update({
        image_url: imageUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", reportId)
      .eq("case_id", caseId)
      .select()
      .single();

    if (error) {
      console.error("updateReportImage error:", error);
      return c.json(
        { error: error.message ?? "Unable to update report image" },
        500,
      );
    }

    return c.json({
      message: "Report image updated successfully",
      report: data,
    });
  } catch (err) {
    console.error("updateReportImage handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Update report description (for doctors)
 */
export const updateReportDescription = async (c: AppContext) => {
  try {
    const caseId = c.req.param("caseId");
    const reportId = c.req.param("reportId");

    if (!caseId || !reportId) {
      return c.json({ error: "caseId and reportId are required" }, 400);
    }

    const json = await c.req.json().catch(() => ({}));
    const description = json.description;

    if (!description || typeof description !== "string") {
      return c.json({ error: "description is required" }, 400);
    }

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      return c.json({ error: "Organization not found" }, 403);
    }

    // Verify case belongs to organization
    const { data: existingCase } = await supabase
      .from("cases")
      .select("id")
      .eq("id", caseId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!existingCase) {
      return c.json({ error: "Report not found" }, 404);
    }

    // Update the report
    const { data, error } = await supabase
      .from("case_reports")
      .update({
        description,
        updated_at: new Date().toISOString(),
      })
      .eq("id", reportId)
      .eq("case_id", caseId)
      .select()
      .single();

    if (error) {
      console.error("updateReportDescription error:", error);
      return c.json(
        { error: error.message ?? "Unable to update report description" },
        500,
      );
    }

    return c.json({
      message: "Report description updated successfully",
      report: data,
    });
  } catch (err) {
    console.error("updateReportDescription handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

/**
 * Export Form F (returns HTML for printing)
 */
export const exportFormFHandler = async (c: AppContext) => {
  console.log("Form F handler called with caseId:", c.req.param("caseId"));
  
  try {
    const caseId = c.req.param("caseId");

    if (!caseId) {
      console.log("Form F error: caseId is required");
      return c.json({ error: "caseId is required" }, 400);
    }

    console.log("Form F: Processing case", caseId);

    const supabase = getSupabaseAdmin(c.env);
    const user = c.get("user");

    console.log("Form F: User ID", user?.id);

    const { data: orgProfile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!orgProfile?.organization_id) {
      console.log("Form F error: Organization not found for user", user?.id);
      return c.json({ error: "Organization not found" }, 403);
    }

    console.log("Form F: Organization ID", orgProfile.organization_id);

    // Fetch case data first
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
      console.log("Form F error: Case not found", caseError);
      return c.json({ error: "Case not found" }, 404);
    }

    console.log("Form F: Case found", caseData.case_number, "Patient ID:", caseData.patient_id);

    // Fetch patient data separately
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
      console.log("Form F error: Patient not found", patientError);
      return c.json({ error: "Patient not found" }, 404);
    }

    console.log("Form F: Patient found", patientData.name);

    // Get organization details (registration_number and phone for Form F)
    const { data: org } = await supabase
      .from("organizations")
      .select("name, registration_number, address, city, phone, form_f_image_url, form_f_config")
      .eq("id", orgProfile.organization_id)
      .single();

    // Get doctor details
    const { data: profile } = await supabase
      .from("profiles")
      .select("first_name, last_name")
      .eq("id", user.id)
      .single();

    console.log("Form F: Generating HTML");

    // Organization's own Form F image or default
    const defaultFormImageUrl = "https://objectstorage.ap-mumbai-1.oraclecloud.com/n/bmuzdalqtcix/b/UltraCare-assets/o/formg2020.jpg";
    const formImageUrl = (org as any)?.form_f_image_url || defaultFormImageUrl;
    const formFConfig = (org as any)?.form_f_config ?? {};

    // Optional: use a specific doctor for Form F (e.g. default_doctor_id) else current user
    let doctorProfile = profile;
    const defaultDoctorId = formFConfig?.default_doctor_id;
    if (defaultDoctorId && defaultDoctorId !== user.id) {
      const { data: docProfile } = await supabase
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", defaultDoctorId)
        .eq("organization_id", orgProfile.organization_id)
        .maybeSingle();
      if (docProfile) doctorProfile = docProfile;
    }

    const { generateFormFFromCase } = await import("../utils/formFGenerator");

    const html = await generateFormFFromCase(
      caseData,
      patientData,
      org || {},
      doctorProfile || {},
      formImageUrl,
      formFConfig
    );

    console.log("Form F: HTML generated, length:", html.length);

    // Mark Form F as generated
    await supabase
      .from("cases")
      .update({
        form_f_generated: true,
        form_f_generated_at: new Date().toISOString(),
        form_f_generated_by: user.id,
      })
      .eq("id", caseId);

    console.log("Form F: Success, returning HTML");

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (err) {
    console.error("exportFormFHandler error:", err);
    return c.json({ 
      error: "Internal Server Error", 
      details: err instanceof Error ? err.message : String(err) 
    }, 500);
  }
};
