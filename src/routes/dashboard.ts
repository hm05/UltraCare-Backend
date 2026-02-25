import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly, staffOnly } from "../middleware/role";
import { getDoctorDashboard, getStaffDashboard } from "../controllers/dashboardController";

const dashboard = new Hono<AppBindings>();

// Protect all dashboard routes with authentication
dashboard.use("*", authMiddleware);

// Doctor dashboard
dashboard.get("/dashboard/doctor", doctorOnly, getDoctorDashboard);

// Staff dashboard
dashboard.get("/dashboard/staff", staffOnly, getStaffDashboard);

export default dashboard;
