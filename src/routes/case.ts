import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { staffOnly, doctorOnly } from "../middleware/role";
import {
  createCaseHandler,
  logVisitHandler,
  createReportHandler,
  doctorDailyCasesHandler,
} from "../controllers/caseController";
import {
  exportReportHtmlHandler,
  exportReportMarkdownHandler,
  printPatientReport,
  updateReportImage,
  updateReportDescription,
} from "../controllers/reportExportController";

const caseRoutes = new Hono<AppBindings>();

// Staff: create a new case (either for a new patient or an existing one)
caseRoutes.post("/cases", authMiddleware, staffOnly, createCaseHandler);

// Staff: log a repeat visit for an existing case
caseRoutes.post(
  "/cases/:caseId/visits",
  authMiddleware,
  staffOnly,
  logVisitHandler,
);

// Doctor: add a diagnostic report for a case
caseRoutes.post(
  "/cases/:caseId/reports",
  authMiddleware,
  doctorOnly,
  createReportHandler,
);

// Doctor: export a report (HTML for PDF + Markdown)
caseRoutes.get(
  "/cases/:caseId/reports/:reportId/export/html",
  authMiddleware,
  doctorOnly,
  exportReportHtmlHandler,
);

caseRoutes.get(
  "/cases/:caseId/reports/:reportId/export/md",
  authMiddleware,
  doctorOnly,
  exportReportMarkdownHandler,
);

// Doctor dashboard: list daily cases with patient info
caseRoutes.get(
  "/doctor/daily-cases",
  authMiddleware,
  doctorOnly,
  doctorDailyCasesHandler,
);

// Print patient report
caseRoutes.get(
  "/cases/:caseId/reports/:reportId/print",
  authMiddleware,
  printPatientReport,
);

// Update report image (doctor only)
caseRoutes.patch(
  "/cases/:caseId/reports/:reportId/image",
  authMiddleware,
  doctorOnly,
  updateReportImage,
);

// Update report description (doctor only)
caseRoutes.patch(
  "/cases/:caseId/reports/:reportId/description",
  authMiddleware,
  doctorOnly,
  updateReportDescription,
);

export default caseRoutes;

