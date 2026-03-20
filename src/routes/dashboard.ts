import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly, staffOnly } from "../middleware/role";
import { getDoctorDashboard, getStaffDashboard } from "../controllers/dashboardController";

const dashboard = new Hono<AppBindings>();

// Protect all dashboard routes with authentication
dashboard.use(
    "/*",
    authMiddleware
);

// Staff dashboard
dashboard.get(
    "/staff",
    staffOnly,
    getStaffDashboard
);

// Doctor dashboard
dashboard.get(
    "/doctor",
    doctorOnly,
    getDoctorDashboard
);

export default dashboard;
