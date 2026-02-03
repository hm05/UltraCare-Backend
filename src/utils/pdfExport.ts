import Handlebars from "handlebars";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

/**
 * Load and compile a Handlebars template from the views directory
 */
export function loadTemplate(templateName: string): HandlebarsTemplateDelegate {
    // For ES modules
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);

    const templatePath = join(__dirname, "..", "views", templateName);
    const templateSource = readFileSync(templatePath, "utf-8");

    return Handlebars.compile(templateSource);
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
