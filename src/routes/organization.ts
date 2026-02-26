import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  getOrganizationInfoHandler,
  updateOrganizationInfoHandler,
  getPricingHandler,
  updatePricingHandler,
  getOrganizationDashboardHandler,
  getReportTemplatesHandler,
  upsertReportTemplateHandler,
  listStaffHandler,
  deleteStaffHandler,
} from "../controllers/organizationController";

const organizationRoutes = new Hono<AppBindings>();

// All routes require authentication
organizationRoutes.use("/*", authMiddleware);

// Organization info
organizationRoutes.get("/organization/info", doctorOnly, getOrganizationInfoHandler);
organizationRoutes.put(
  "/organization/info",
  doctorOnly,
  updateOrganizationInfoHandler,
);

// Pricing settings
organizationRoutes.get(
  "/organization/settings/pricing",
  doctorOnly,
  getPricingHandler,
);
organizationRoutes.put(
  "/organization/settings/pricing",
  doctorOnly,
  updatePricingHandler,
);

// Organization dashboard
organizationRoutes.get(
  "/organization/dashboard",
  doctorOnly,
  getOrganizationDashboardHandler,
);

// Report templates
organizationRoutes.get(
  "/organization/templates",
  getReportTemplatesHandler,
);
organizationRoutes.put(
  "/organization/templates/:reportType",
  doctorOnly,
  upsertReportTemplateHandler,
);

// Staff management
organizationRoutes.get(
  "/organization/staff",
  doctorOnly,
  listStaffHandler,
);
organizationRoutes.delete(
  "/organization/staff/:staffId",
  doctorOnly,
  deleteStaffHandler,
);

export default organizationRoutes;
