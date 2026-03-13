import Handlebars from "handlebars";
import {
    collectionReportTemplate,
    collectionReportModifiedTemplate,
    referralDoctorTemplate,
    referralDashboardTemplate,
    reportHtmlTemplate,
    reportMarkdownTemplate,
    patientReportPrintTemplate,
} from "./pdfTemplates";

// In-memory template registry — avoids fs access in Cloudflare Workers.
const TEMPLATE_SOURCES: Record<string, string> = {
    "collection-report.hbs": collectionReportTemplate,
    "collection-report-modified.hbs": collectionReportModifiedTemplate,
    "referral-doctor-report.hbs": referralDoctorTemplate,
    "referral-dashboard.hbs": referralDashboardTemplate,
    "report.html.hbs": reportHtmlTemplate,
    "report.md.hbs": reportMarkdownTemplate,
    "patient-report-print.hbs": patientReportPrintTemplate,
};

const TEMPLATE_CACHE: Record<string, HandlebarsTemplateDelegate> = {};

/**
 * Load and compile a Handlebars template from the in-memory registry
 */
export function loadTemplate(templateName: string): HandlebarsTemplateDelegate {
    if (TEMPLATE_CACHE[templateName]) return TEMPLATE_CACHE[templateName];

    const source = TEMPLATE_SOURCES[templateName];
    if (!source) {
        throw new Error(`Template '${templateName}' is not registered in TEMPLATE_SOURCES.`);
    }

    const compiled = Handlebars.compile(source);
    TEMPLATE_CACHE[templateName] = compiled;
    return compiled;
}

/**
 * Generate HTML from template and data
 */
export function generateHtml(templateName: string, data: any): string {
    const template = loadTemplate(templateName);
    return template(data);
}

/**
 * Helper to format currency
 */
Handlebars.registerHelper("currency", function (amount: number) {
    return `₹${amount.toFixed(2)}`;
});

/**
 * Helper to format date
 */
Handlebars.registerHelper("formatDate", function (dateString: string) {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
});

/**
 * Helper to format datetime
 */
Handlebars.registerHelper("formatDateTime", function (dateString: string) {
    const date = new Date(dateString);
    return date.toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
});

/**
 * Helper to uppercase text
 */
Handlebars.registerHelper("uppercase", function (text: string) {
    return text ? text.toUpperCase() : "";
});
