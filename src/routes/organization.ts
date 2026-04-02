import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  getOrganizationInfo,
  updateOrganizationInfo,
  getPricing,
  updatePricing,
  getOrganizationDashboard,
  getReportTemplates,
  upsertReportTemplate,
  listStaff,
  createStaff,
  deleteStaff,
  organizationSetup,
} from "../controllers/organizationController";

const organizationRoutes = new Hono<AppBindings>();

organizationRoutes.use(
  "/*",
  authMiddleware
);

// Organization setup

organizationRoutes.post(
  "/setup",
  doctorOnly,
  organizationSetup
)

// Organization info
organizationRoutes.get(
  "/info",
  doctorOnly,
  getOrganizationInfo
);

organizationRoutes.put(
  "/info",
  doctorOnly,
  updateOrganizationInfo,
);

// Organization dashboard
organizationRoutes.get(
  "/dashboard",
  doctorOnly,
  getOrganizationDashboard,
);

// Pricing settings
organizationRoutes.get(
  "/settings/pricing",
  doctorOnly,
  getPricing,
);
organizationRoutes.put(
  "/settings/pricing",
  doctorOnly,
  updatePricing,
);

// Report templates
organizationRoutes.get(
  "/templates",
  getReportTemplates,
);

organizationRoutes.put(
  "/templates/:reportType",
  doctorOnly,
  upsertReportTemplate,
);

// Staff management
organizationRoutes.get(
  "/staff",
  doctorOnly,
  listStaff,
);

organizationRoutes.post(
  "/staff",
  doctorOnly,
  createStaff
)

organizationRoutes.delete(
  "/staff/:staffId",
  doctorOnly,
  deleteStaff,
);

export default organizationRoutes;
