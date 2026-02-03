import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  getOrganizationPricingHandler,
  upsertOrganizationPricingHandler,
} from "../controllers/organizationController";

const organizationRoutes = new Hono<AppBindings>();

// Doctor/Admin: view current organization pricing (for prefill on staff case creation)
organizationRoutes.get(
  "/organization/settings/pricing",
  authMiddleware,
  doctorOnly,
  getOrganizationPricingHandler,
);

// Doctor/Admin: update organization default pricing
organizationRoutes.put(
  "/organization/settings/pricing",
  authMiddleware,
  doctorOnly,
  upsertOrganizationPricingHandler,
);

export default organizationRoutes;

