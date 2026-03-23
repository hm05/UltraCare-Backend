import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  createCaseHandler,
  editCaseHandler,
  deleteCaseHandler,
  logVisitHandler,
  createReportHandler,
  doctorDailyCasesHandler,
  listAllCasesHandler,
  getCaseDetailHandler,
  deleteReportHandler,
  createDocumentHandler,
  deleteDocumentHandler,
} from "../controllers/caseController";
import {
  exportReportHtmlHandler,
  exportReportMarkdownHandler,
  printPatientReport,
  updateReportImage,
  updateReportDescription,
  emailReportHandler,
  exportFormFHandler,
} from "../controllers/reportExportController";

const caseRoutes = new Hono<AppBindings>();

caseRoutes.use(
  "/*", 
  authMiddleware
);

// List all cases with search + pagination
caseRoutes.get(
  "/",
  listAllCasesHandler
);

// Create case
caseRoutes.post(
  "/", 
  createCaseHandler
);

// Edit case
caseRoutes.put(
  "/:caseId", 
  editCaseHandler
);

// Delete case (soft delete)
caseRoutes.delete(
  "/:caseId", 
  doctorOnly, 
  deleteCaseHandler
);

// Log visit
caseRoutes.post(
  "/:caseId/visits",
  logVisitHandler
);

// For report creation and modification
caseRoutes.post(
  "/:caseId/reports",
  doctorOnly,
  createReportHandler
);

// For report deletion
caseRoutes.delete(
  "/:caseId/reports/:reportId",
  doctorOnly,
  deleteReportHandler
);

// Print patient report
caseRoutes.get(
  "/:caseId/reports/:reportId/print",
  printPatientReport,
);

// Report exports
caseRoutes.get(
  "/:caseId/reports/:reportId/export/html",
  exportReportHtmlHandler,
);

caseRoutes.get(
  "/:caseId/reports/:reportId/export/md",
  exportReportMarkdownHandler,
);

// Used to generate Form F for patient
caseRoutes.get(
  "/:caseId/form-f",
  exportFormFHandler,
);

// Email's the report to self or other doctor's
caseRoutes.post(
  "/:caseId/reports/:reportId/email",
  doctorOnly, // Can be doctorOnly or authenticated depending on needs, but keeping matching with other export handlers
  emailReportHandler,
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

// Document creation
caseRoutes.post(
  "/:caseId/documents",
  createDocumentHandler
);
caseRoutes.delete(
  "/:caseId/documents/:documentId", 
  deleteDocumentHandler
);

// Doctor daily cases
caseRoutes.get(
  "/today",
  doctorDailyCasesHandler
);


// Get single case detail
caseRoutes.get(
  "/:caseId",
  getCaseDetailHandler
);

export default caseRoutes;
