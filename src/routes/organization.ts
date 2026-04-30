import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  getStaffList,
  getStaffDetail,
  createStaff as createHRStaff,
  updateStaff as updateHRStaff,
  deleteStaff as deleteHRStaff,
  markStaffAbsent
} from "../controllers/staffController";
import {
  getOrganizationInfo,
  updateOrganizationInfo,
  getPricing,
  updatePricing,
  getOrganizationDashboard,
  getReportTemplates,
  upsertReportTemplate,
  listUsers,
  createUser,
  deleteUser,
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
  "/users",
  doctorOnly,
  listUsers,
);

organizationRoutes.post(
  "/users",
  doctorOnly,
  createUser
)

organizationRoutes.delete(
  "/users/:userId",
  doctorOnly,
  deleteUser,
);


// HR Staff management
organizationRoutes.get(
  "/staff",
  getStaffList,
);

organizationRoutes.post(
  "/staff",
  doctorOnly,
  createHRStaff
);

organizationRoutes.get(
  "/staff/:id",
  getStaffDetail
);

organizationRoutes.put(
  "/staff/:id",
  doctorOnly,
  updateHRStaff
);

organizationRoutes.delete(
  "/staff/:id",
  doctorOnly,
  deleteHRStaff
);

organizationRoutes.post(
  "/staff/:id/absent",
  doctorOnly,
  markStaffAbsent
);

export default organizationRoutes;
