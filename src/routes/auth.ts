import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { rateLimitRegister, rateLimitLogin } from "../middleware/rateLimit";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  loginHandler,
  registerHandler,
  staffLoginHandler,
  createStaffHandler,
  staffForgotPasswordHandler,
  adminResetPasswordHandler,
} from "../controllers/authController";

const authRoutes = new Hono<AppBindings>();

authRoutes.post("/login", rateLimitLogin, loginHandler);
authRoutes.post("/register", rateLimitRegister, registerHandler);

// Staff login with username (no auth required)
authRoutes.post("/staff/login", rateLimitLogin, staffLoginHandler);

// Staff side: trigger email-based password reset
authRoutes.post("/staff/forgot-password", staffForgotPasswordHandler);

// Doctor/Admin side: authenticated + role-restricted hard reset
authRoutes.post(
  "/admin/reset-password",
  authMiddleware,
  doctorOnly,
  adminResetPasswordHandler,
);

// Doctor/Admin: create a new staff user under their organization
authRoutes.post(
  "/staff/create",
  authMiddleware,
  doctorOnly,
  createStaffHandler,
);

export default authRoutes;

