import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { rateLimitLogin, rateLimitRegister } from "../middleware/rateLimit";
import { doctorOnly } from "../middleware/role";
import {
  loginHandler,
  registerHandler,
  organizationSetupHandler,
  staffForgotPasswordHandler,
  adminResetPasswordHandler,
  staffLoginHandler,
  createStaffHandler,
} from "../controllers/authController";

const authRoutes = new Hono<AppBindings>();

// Public routes (rate limited)
authRoutes.post("/login", rateLimitLogin, loginHandler);
authRoutes.post("/register", rateLimitRegister, registerHandler);
authRoutes.post("/staff/login", rateLimitLogin, staffLoginHandler);
authRoutes.post("/staff/forgot-password", staffForgotPasswordHandler);

// Protected routes
authRoutes.post(
  "/organization/setup",
  authMiddleware,
  organizationSetupHandler,
);

authRoutes.post(
  "/staff/create",
  authMiddleware,
  doctorOnly,
  createStaffHandler,
);

authRoutes.post(
  "/admin/reset-password",
  authMiddleware,
  doctorOnly,
  adminResetPasswordHandler,
);

export default authRoutes;
