import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  listReportsHandler,
  getReportHandler,
  createReportHandlerNew,
  updateReportHandler,
  updateReportStatusHandler,
  addReportImageHandler,
  updateReportImageHandler,
  deleteReportImageHandler,
  reorderReportImagesHandler,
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
  listReportsHandler
);

/**
 * Create new report
 * POST /api/reports/:caseId
 */
reportRoutes.post(
  "/:caseId", 
  doctorOnly, 
  createReportHandlerNew
);

/**
 * Get single report with all images
 * GET /api/cases/:caseId/reports/:reportId
 */
reportRoutes.get(
  "/:caseId/:reportId",
  getReportHandler
);

/**
 * Update report (edit)
 * PUT /api/reports/:caseId/:reportId
 */
reportRoutes.put(
  "/:caseId/:reportId", 
  doctorOnly, 
  updateReportHandler
);

/**
 * Update report status (draft → final → signed)
 * PATCH /api/reports/:caseId/:reportId/status
 */
reportRoutes.patch(
  "/:caseId/:reportId/status",
  doctorOnly,
  updateReportStatusHandler
);

/**
 * Add image to report
 * POST /api/reports/:caseId/:reportId/images
 */
reportRoutes.post(
  "/:caseId/:reportId/images",
  doctorOnly,
  addReportImageHandler
);

/**
 * Update image (caption, order, key status)
 * PUT /api/reports/:caseId/:reportId/images
 */
reportRoutes.put(
  "/:caseId/:reportId/images",
  doctorOnly,
  updateReportImageHandler
);

/**
 * Delete image from report
 * DELETE /api/reports/:caseId/:reportId/images
 */
reportRoutes.delete(
  "/:caseId/:reportId/images",
  doctorOnly,
  deleteReportImageHandler
);

/**
 * Reorder images
 * POST /api/reports/:caseId/:reportId/images/reorder
 */
reportRoutes.post(
  "/:caseId/:reportId/images/reorder",
  doctorOnly,
  reorderReportImagesHandler
);

export default reportRoutes;
