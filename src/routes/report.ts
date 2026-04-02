import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  listReports,
  getReport,
  createReport,
  updateReport,
  updateReportStatus,
  addReportImage,
  updateReportImage,
  deleteReportImage,
  reorderReportImages,
} from "../controllers/reportController";

const reportRoutes = new Hono<AppBindings>();

// All routes require authentication
reportRoutes.use("/*", authMiddleware);

// ============================================================================
// Report CRUD
// ============================================================================

/**
 * List all reports for a case
 * GET /api/reports/:caseId
 */
reportRoutes.get(
  "/:caseId", 
  listReports
);

/**
 * Create new report
 * POST /api/reports/:caseId
 */
reportRoutes.post(
  "/:caseId", 
  doctorOnly, 
  createReport
);

/**
 * Get single report with all images
 * GET /api/cases/:caseId/reports/:reportId
 */
reportRoutes.get(
  "/:caseId/:reportId",
  getReport
);

/**
 * Update report (edit)
 * PUT /api/reports/:caseId/:reportId
 */
reportRoutes.put(
  "/:caseId/:reportId", 
  doctorOnly, 
  updateReport
);

/**
 * Update report status (draft → final → signed)
 * PATCH /api/reports/:caseId/:reportId/status
 */
reportRoutes.patch(
  "/:caseId/:reportId/status",
  doctorOnly,
  updateReportStatus
);

/**
 * Add image to report
 * POST /api/reports/:caseId/:reportId/images
 */
reportRoutes.post(
  "/:caseId/:reportId/images",
  doctorOnly,
  addReportImage
);

/**
 * Update image (caption, order, key status)
 * PUT /api/reports/:caseId/:reportId/images
 */
reportRoutes.put(
  "/:caseId/:reportId/images",
  doctorOnly,
  updateReportImage
);

/**
 * Delete image from report
 * DELETE /api/reports/:caseId/:reportId/images
 */
reportRoutes.delete(
  "/:caseId/:reportId/images",
  doctorOnly,
  deleteReportImage
);

/**
 * Reorder images
 * POST /api/reports/:caseId/:reportId/images/reorder
 */
reportRoutes.post(
  "/:caseId/:reportId/images/reorder",
  doctorOnly,
  reorderReportImages
);

export default reportRoutes;
