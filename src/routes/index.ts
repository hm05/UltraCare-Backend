import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import authRoutes from "./auth";
import userRoutes from "./user";
import caseRoutes from "./case";
import reportRoutes from "./report";
import patientRoutes from "./patient";
import organizationRoutes from "./organization";
import dashboardRoutes from "./dashboard";
import referralRoutes from "./referral";
import collectionRoutes from "./collection";
import uploadRoutes from "./upload";
import contactRoutes from "./contact";
import logRoutes from "./log";

const api = new Hono<AppBindings>();

/**
 * Health check endpoint
 * @external /api/health
 */
api.get("/health", (c) => {
  return c.json({ status: "ok" });
});

/**
 * Debug Sentry endpoint
 * @external /api/debug-sentry
 */
api.get("/debug-sentry", () => {
  throw new Error("Debug Sentry error");
});

/**
 * Authentication endpoints
 * @external /api/auth/doctor-login
 * @external /api/auth/doctor-register
 * @external /api/auth/staff-login
 * @external /api/auth/staff-forgot-password
 * @external /api/auth/admin-reset-password
 */
api.route("/auth", authRoutes);

/**
 * User details
 * @external /api/user (GET, PUT)
 * @external /api/user/picture
 */
api.route("/user", userRoutes);

/**
 * Case management
 * @external /api/cases (GET, POST)
 * @external /api/cases/:caseId (GET, PUT, DELETE)
 * @external /api/cases/:caseId/visits
 * @external /api/cases/:caseId/reports
 * @external /api/cases/:caseId/reports/:reportId
 * @external /api/cases/:caseId/reports/:reportId/email
 * @external /api/cases/:caseId/reports/:reportId/print
 * @external /api/cases/:caseId/reports/:reportId/image
 * @external /api/cases/:caseId/reports/:reportId/description
 * @external /api/cases/:caseId/reports/:reportId/export/html
 * @external /api/cases/:caseId/reports/:reportId/export/md
 * @external /api/cases/:caseId/form-f
 * @external /api/cases/:caseId/documents
 * @external /api/cases/:caseId/documents/:documentId 
 * @external /api/cases/today
 */
api.route("/cases", caseRoutes);

/**
 * Clinical Reporting System
 * @external /api/reports/:caseId (GET, POST)
 * @external /api/reports/:caseId/:reportId (GET, PUT)
 * @external /api/reports/:caseId/:reportId/status (PATCH)
 * @external /api/reports/:caseId/:reportId/images (POST, PUT, DELETE)
 * @external /api/reports/:caseId/:reportId/images/reorder (POST)
 */
api.route("/reports", reportRoutes);

/**
 * Patient management
 * @external /api/patients/search
 * @external /api/patients/:patientId/chronology
 */
api.route("/patients", patientRoutes);

/**
 * Organization management
 * @external /api/organization/setup (POST)
 * @external /api/organization/info (GET, PUT)
 * @external /api/organization/dashboard (GET)
 * @external /api/organization/settings/pricing (GET, PUT)
 * @external /api/organization/templates (GET)
 * @external /api/organization/templates/:reportType (PUT)
 * @external /api/organization/staff (GET, POST)
 * @external /api/organization/staff/:staffId (DELETE)
 */
api.route("/organization", organizationRoutes);

/**
 * Dashboards
 * @external /api/dashboard/staff (GET)
 * @external /api/dashboard/doctor (GET)
 */
api.route("/dashboard", dashboardRoutes);

/**
 * Referral doctors
 * @external /api/referral/doctors (POST, GET)
 * @external /api/referral/doctors/:doctorId (DELETE)
 * @external /api/referral/doctors/:doctorId/report (GET)
 * @external /api/referral/doctors/:doctorId/export/pdf (GET)
 * @external /api/referral/dashboard/export (GET)
 */
api.route("/referral", referralRoutes);

/**
 * Collection reports
 * @external /api/collection
 * @external /api/collection/export/md
 * @external /api/collection/export/pdf
 * @external /api/collection/export/xlsx
 * @external /api/collection/export/modified
 */
api.route("/collection", collectionRoutes);

/**
 * File uploads (OCI)
 * @external /api/upload/file (GET, POST)
 * @external /api/upload/signed-url (GET)
 * @external /api/upload/:filename (GET, DELETE)
 */
api.route("/upload", uploadRoutes);

/**
 * Contact form (public)
 * @external /api/contact
 */
api.route("/contact", contactRoutes);

/**
 * Activity Logs
 * @external /api/logs
 */
api.route("/logs", logRoutes);

export default api;
