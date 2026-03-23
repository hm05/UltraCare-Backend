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
  createStaffHandler,
  deleteStaffHandler,
  organizationSetupHandler,
} from "../controllers/organizationController";

const organizationRoutes = new Hono<AppBindings>();

organizationRoutes.use(
  "/*",
  authMiddleware
);

// Organization setup

organizationRoutes.post(
  "/setup",
  organizationSetupHandler
)

// Organization info
organizationRoutes.get(
  "/info",
  doctorOnly,
  getOrganizationInfoHandler
);

organizationRoutes.put(
  "/info",
  doctorOnly,
  updateOrganizationInfoHandler,
);

// Organization dashboard
organizationRoutes.get(
  "/dashboard",
  doctorOnly,
  getOrganizationDashboardHandler,
);

// Pricing settings
organizationRoutes.get(
  "/settings/pricing",
  doctorOnly,
  getPricingHandler,
);
organizationRoutes.put(
  "/settings/pricing",
  doctorOnly,
  updatePricingHandler,
);

// Report templates
organizationRoutes.get(
  "/templates",
  getReportTemplatesHandler,
);

organizationRoutes.put(
  "/templates/:reportType",
  doctorOnly,
  upsertReportTemplateHandler,
);

// Staff management
organizationRoutes.get(
  "/staff",
  doctorOnly,
  listStaffHandler,
);

organizationRoutes.post(
  "/staff",
  doctorOnly,
  createStaffHandler
)

organizationRoutes.delete(
  "/staff/:staffId",
  doctorOnly,
  deleteStaffHandler,
);

export default organizationRoutes;
