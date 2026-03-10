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
 * Authentication endpoints
 * @external /api/login
 * @external /api/register
 * @external /api/organization/setup
 * @external /api/admin/reset-password
 * @external /api/staff/create
 * @external /api/staff/login
 * @external /api/staff/forgot-password
 */
api.route("/api", authRoutes);

/**
 * User details
 * @external /api/me
 * @external /api/profile
 */
api.route("/api", userRoutes);

/**
 * Case management
 * @external /api/cases (POST, PUT, DELETE)
 * @external /api/cases/:caseId/visits
 * @external /api/cases/:caseId/reports (legacy)
 * @external /api/cases/:caseId/reports/:reportId/print
 * @external /api/cases/:caseId/reports/:reportId/image
 * @external /api/cases/:caseId/reports/:reportId/description
 * @external /api/cases/:caseId/reports/:reportId/export/html
 * @external /api/cases/:caseId/reports/:reportId/export/md
 * @external /api/doctor/daily-cases
 */
api.route("/api", caseRoutes);

/**
 * Clinical Reporting System (New)
 * @external /api/cases/:caseId/reports (GET, POST, PUT)
 * @external /api/cases/:caseId/reports/:reportId (GET, PUT)
 * @external /api/cases/:caseId/reports/:reportId/status (PATCH)
 * @external /api/reports/:reportId/images (POST, PUT, DELETE)
 * @external /api/reports/:reportId/images/reorder (POST)
 */
api.route("/api", reportRoutes);

/**
 * Patient management
 * @external /api/patients/search
 * @external /api/patients/:patientId/chronology
 */
api.route("/api", patientRoutes);

/**
 * Organization management
 * @external /api/organization/info
 * @external /api/organization/dashboard
 * @external /api/organization/settings/pricing
 * @external /api/organization/templates
 * @external /api/organization/staff
 */
api.route("/api", organizationRoutes);

/**
 * Dashboards
 * @external /api/dashboard/staff
 * @external /api/dashboard/doctor
 */
api.route("/api", dashboardRoutes);

/**
 * Referral doctors
 * @external /api/referral/doctors (POST, GET, DELETE)
 * @external /api/referral/doctors/:doctorId/report
 * @external /api/referral/doctors/:doctorId/export/pdf
 * @external /api/referral/dashboard/export
 */
api.route("/api", referralRoutes);

/**
 * Collection reports
 * @external /api/collection
 * @external /api/collection/export/md
 * @external /api/collection/export/pdf
 * @external /api/collection/export/xlsx
 * @external /api/collection/export/modified
 */
api.route("/api", collectionRoutes);

/**
 * File uploads (OCI)
 * @external /api/upload/file
 * @external /api/upload/files
 * @external /api/upload/file/:filename/url
 * @external /api/upload/file/:filename/delete
 */
api.route("/api/upload", uploadRoutes);

/**
 * Contact form (public)
 * @external /api/contact
 */
api.route("/api", contactRoutes);

/**
 * Activity Logs
 * @external /api/logs
 */
api.route("/api/logs", logRoutes);

export default api;
