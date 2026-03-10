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
 * GET /api/cases/:caseId/reports
 */
reportRoutes.get("/cases/:caseId/reports", listReportsHandler);

/**
 * Get single report with all images
 * GET /api/cases/:caseId/reports/:reportId
 */
reportRoutes.get("/cases/:caseId/reports/:reportId", getReportHandler);

/**
 * Create new report
 * POST /api/cases/:caseId/reports
 */
reportRoutes.post("/cases/:caseId/reports", doctorOnly, createReportHandlerNew);

/**
 * Update report (edit)
 * PUT /api/cases/:caseId/reports/:reportId
 */
reportRoutes.put("/cases/:caseId/reports/:reportId", doctorOnly, updateReportHandler);

/**
 * Update report status (draft → final → signed)
 * PATCH /api/cases/:caseId/reports/:reportId/status
 */
reportRoutes.patch("/cases/:caseId/reports/:reportId/status", doctorOnly, updateReportStatusHandler);

// ============================================================================
// Report Images
// ============================================================================

/**
 * Add image to report
 * POST /api/reports/:reportId/images
 */
reportRoutes.post("/reports/:reportId/images", doctorOnly, addReportImageHandler);

/**
 * Update image (caption, order, key status)
 * PUT /api/reports/:reportId/images/:imageId
 */
reportRoutes.put("/reports/:reportId/images/:imageId", doctorOnly, updateReportImageHandler);

/**
 * Delete image from report
 * DELETE /api/reports/:reportId/images/:imageId
 */
reportRoutes.delete("/reports/:reportId/images/:imageId", doctorOnly, deleteReportImageHandler);

/**
 * Reorder images
 * POST /api/reports/:reportId/images/reorder
 */
reportRoutes.post("/reports/:reportId/images/reorder", doctorOnly, reorderReportImagesHandler);

export default reportRoutes;
