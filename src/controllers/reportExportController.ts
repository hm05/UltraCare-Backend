import type { Context } from "hono";
import Handlebars from "handlebars";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";

type AppContext = Context<AppBindings>;

const htmlTemplateSource = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Diagnostic Report - {{patient.name}}</title>
    <style>
      body {
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
          sans-serif;
        margin: 24px;
        color: #111827;
      }
      h1,
      h2,
      h3 {
        margin: 0 0 8px;
      }
      .section {
        margin-bottom: 20px;
      }
      .label {
        font-weight: 600;
      }
      table {
        border-collapse: collapse;
        width: 100%;
      }
      td {
        padding: 4px 8px;
        vertical-align: top;
      }
    </style>
  </head>
  <body>
    <h1>Diagnostic Report</h1>
    <p>Generated at: {{generatedAt}}</p>

    <div class="section">
      <h2>Patient Information</h2>
      <table>
        <tr>
          <td class="label">Name</td>
          <td>{{patient.name}}</td>
        </tr>
        <tr>
          <td class="label">Age</td>
          <td>{{patient.age}}</td>
        </tr>
        <tr>
          <td class="label">Address</td>
          <td>{{patient.address}}</td>
        </tr>
        <tr>
          <td class="label">Guardian</td>
          <td>{{patient.guardian_name}}</td>
        </tr>
        <tr>
          <td class="label">Phone</td>
          <td>{{patient.phone}}</td>
        </tr>
      </table>
    </div>

    <div class="section">
      <h2>Case Details</h2>
      <table>
        <tr>
          <td class="label">Service Type</td>
          <td>{{case.service_type}}</td>
        </tr>
        <tr>
          <td class="label">Referred By</td>
          <td>{{case.referred_by}}</td>
        </tr>
        <tr>
          <td class="label">Amount</td>
          <td>{{case.amount}}</td>
        </tr>
        <tr>
          <td class="label">Payment Mode</td>
          <td>{{case.payment_mode}}</td>
        </tr>
        <tr>
          <td class="label">Case Created At</td>
          <td>{{case.created_at}}</td>
        </tr>
      </table>
    </div>

    <div class="section">
      <h2>Report</h2>
      <h3>Type: {{report.type}}</h3>
      <p>{{report.content}}</p>
    </div>

    {{#if doctor}}
    <div class="section">
      <h2>Doctor</h2>
      <p>{{doctor.name}} ({{doctor.email}})</p>
    </div>
    {{/if}}
  </body>
</html>`;

const markdownTemplateSource = `# Diagnostic Report - {{patient.name}}

Generated at: {{generatedAt}}

## Patient Information
- **Name**: {{patient.name}}
- **Age**: {{patient.age}}
- **Address**: {{patient.address}}
- **Guardian**: {{patient.guardian_name}}
- **Phone**: {{patient.phone}}

## Case Details
- **Service Type**: {{case.service_type}}
- **Referred By**: {{case.referred_by}}
- **Amount**: {{case.amount}}
- **Payment Mode**: {{case.payment_mode}}
- **Case Created At**: {{case.created_at}}

## Report
- **Type**: {{report.type}}

{{report.content}}

{{#if doctor}}
## Doctor
- **Name**: {{doctor.name}}
- **Email**: {{doctor.email}}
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

  const supabase = getSupabase(c.env);
  const user = c.get("user");

  const { data, error } = await supabase
    .from("case_reports")
    .select(
      `
      id,
      type,
      content,
      created_at,
      case:cases (
        id,
        service_type,
        referred_by,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id,
          name,
          age,
          address,
          guardian_name,
          phone
        )
      )
    `,
    )
    .eq("id", reportId)
    .eq("case_id", caseId)
    .single();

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

  const { data: doctorProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const generatedAt = new Date().toISOString();

  const context = {
    generatedAt,
    report: {
      id: data.id,
      type: data.type,
      content: data.content,
      created_at: data.created_at,
    },
    case: {
      id: caseData.id,
      service_type: caseData.service_type,
      referred_by: caseData.referred_by,
      amount: caseData.amount,
      payment_mode: caseData.payment_mode,
      created_at: caseData.created_at,
    },
    patient: patientData,
    doctor: doctorProfile
      ? {
        name: doctorProfile.full_name ?? "Doctor",
        email: user.email ?? "",
      }
      : {
        name: "Doctor",
        email: user.email ?? "",
      },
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

    const supabase = getSupabase(c.env);
    const user = c.get("user");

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
        case:cases (
          id,
          service_type,
          referred_by,
          amount,
          payment_mode,
          created_at,
          patient:patients (
            id,
            name,
            age,
            address,
            guardian_name,
            phone
          )
        )
      `,
      )
      .eq("id", reportId)
      .eq("case_id", caseId)
      .single();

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

    // Get doctor/organization info
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, organization_id")
      .eq("id", user.id)
      .maybeSingle();

    const { data: org } = profile?.organization_id
      ? await supabase
        .from("organizations")
        .select("name")
        .eq("id", profile.organization_id)
        .maybeSingle()
      : { data: null };

    const generatedAt = new Date().toISOString();

    // Use the new patient-report-print template
    const { generateHtml } = await import("../utils/pdfExport");
    const html = generateHtml("patient-report-print.hbs", {
      generatedAt,
      organizationName: org?.name || undefined,
      patient: patientData,
      case: {
        id: caseData.id,
        service_type: caseData.service_type,
        referred_by: caseData.referred_by,
        amount: caseData.amount,
        payment_mode: caseData.payment_mode,
        created_at: caseData.created_at,
      },
      report: {
        id: data.id,
        type: data.type,
        content: data.content,
        description: data.description,
        image_url: data.image_url,
        created_at: data.created_at,
      },
      doctor: profile
        ? {
          name: profile.full_name ?? "Doctor",
          email: user.email ?? "",
        }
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

    const supabase = getSupabase(c.env);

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

    const supabase = getSupabase(c.env);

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
