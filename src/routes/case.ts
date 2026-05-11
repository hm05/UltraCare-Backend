import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  createCase,
  editCase,
  deleteCase,
  logVisit,
  createReport,
  getDailyCases,
  getDailyRevisits,
  listAllCases,
  getCaseDetail,
  deleteReport,
  createDocument,
  deleteDocument,
} from "../controllers/caseController";
import {
  exportReportPdf,
  exportReportHtml,
  printPatientReport,
  updateReportImage,
  updateReportDescription,
  emailReport,
  exportFormF,
} from "../controllers/reportExportController";

const caseRoutes = new Hono<AppBindings>();

caseRoutes.use(
  "/*", 
  authMiddleware
);

// ─────────────────────────────────────────────────────────────────────────────
// STATIC ROUTES (must be registered before parameterised routes)
// ─────────────────────────────────────────────────────────────────────────────
// IMPORTANT: Static routes must be registered before parameterised routes.
// Example: /today must come before /:caseId. Never reorder without checking this.

// List all cases with search + pagination
caseRoutes.get(
  "/",
  listAllCases
);

// Create case
caseRoutes.post(
  "/", 
  createCase
);

// Doctor daily cases
caseRoutes.get(
  "/today",
  getDailyCases
);

// Doctor daily revisits
caseRoutes.get(
  "/revisits/daily",
  getDailyRevisits
);

// ─────────────────────────────────────────────────────────────────────────────
// PARAMETERISED ROUTES
// ─────────────────────────────────────────────────────────────────────────────

// Edit case
caseRoutes.put(
  "/:caseId", 
  editCase
);

// Delete case (soft delete)
caseRoutes.delete(
  "/:caseId", 
  doctorOnly, 
  deleteCase
);

// Log visit
caseRoutes.post(
  "/:caseId/visits",
  logVisit
);

// For report creation and modification
caseRoutes.post(
  "/:caseId/reports",
  doctorOnly,
  createReport
);

// For report deletion
caseRoutes.delete(
  "/:caseId/reports/:reportId",
  doctorOnly,
  deleteReport
);

// Print patient report
caseRoutes.get(
  "/:caseId/reports/:reportId/print",
  printPatientReport,
);

// Report exports
caseRoutes.get(
  "/:caseId/reports/:reportId/export/pdf",
  exportReportPdf,
);

caseRoutes.get(
  "/:caseId/reports/:reportId/export/html",
  exportReportHtml,
);

// Used to generate Form F for patient
caseRoutes.get(
  "/:caseId/form-f",
  exportFormF,
);

// Email the report to self or other doctor
caseRoutes.post(
  "/:caseId/reports/:reportId/email",
  doctorOnly,
  emailReport,
);

// Report image/description updates — doctor only
caseRoutes.patch(
  "/:caseId/reports/:reportId/image",
  doctorOnly,
  updateReportImage,
);

// Adds the report in the case description
caseRoutes.patch(
  "/:caseId/reports/:reportId/description",
  doctorOnly,
  updateReportDescription,
);

// Document operations
caseRoutes.post(
  "/:caseId/documents",
  createDocument
);
caseRoutes.delete(
  "/:caseId/documents/:documentId", 
  deleteDocument
);

// Get single case detail (last, most general parameterised route)
caseRoutes.get(
  "/:caseId",
  getCaseDetail
);

export default caseRoutes;
