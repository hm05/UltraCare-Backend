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

// All routes require authentication
caseRoutes.use("/*", authMiddleware);

// Create case — now accessible by both doctor and staff (access check in controller)
caseRoutes.post("/cases", createCaseHandler);

// Edit case — accessible by both doctor and staff
caseRoutes.put("/cases/:caseId", editCaseHandler);

// Delete case — doctor only (soft delete)
caseRoutes.delete("/cases/:caseId", doctorOnly, deleteCaseHandler);

// Log visit — staff operation primarily but anyone authenticated can do it
caseRoutes.post("/cases/:caseId/visits", logVisitHandler);

// Reports — doctor only for creation and modification
caseRoutes.post("/cases/:caseId/reports", doctorOnly, createReportHandler);
caseRoutes.delete("/cases/:caseId/reports/:reportId", doctorOnly, deleteReportHandler);

// Documents — accessible by both doctor and staff
caseRoutes.post("/cases/:caseId/documents", createDocumentHandler);
caseRoutes.delete("/cases/:caseId/documents/:documentId", deleteDocumentHandler);

// Report exports
caseRoutes.get(
  "/cases/:caseId/reports/:reportId/export/html",
  doctorOnly,
  exportReportHtmlHandler,
);
caseRoutes.get(
  "/cases/:caseId/reports/:reportId/export/md",
  doctorOnly,
  exportReportMarkdownHandler,
);
caseRoutes.get(
  "/cases/:caseId/reports/:reportId/print",
  printPatientReport,
);
caseRoutes.get(
  "/cases/:caseId/form-f",
  exportFormFHandler,
);
caseRoutes.post(
  "/cases/:caseId/reports/:reportId/email",
  doctorOnly, // Can be doctorOnly or authenticated depending on needs, but keeping matching with other export handlers
  emailReportHandler,
);

// Report image/description updates — doctor only
caseRoutes.patch(
  "/cases/:caseId/reports/:reportId/image",
  doctorOnly,
  updateReportImage,
);
caseRoutes.patch(
  "/cases/:caseId/reports/:reportId/description",
  doctorOnly,
  updateReportDescription,
);

// Doctor daily cases
caseRoutes.get("/doctor/daily-cases", doctorDailyCasesHandler);

// List all cases with search + pagination
caseRoutes.get("/cases", listAllCasesHandler);

// Get single case detail
caseRoutes.get("/cases/:caseId", getCaseDetailHandler);

export default caseRoutes;
