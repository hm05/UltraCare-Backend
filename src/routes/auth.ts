import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { rateLimitLogin, rateLimitRegister } from "../middleware/rateLimit";
import { doctorOnly } from "../middleware/role";
import {
  loginHandler,
  registerHandler,
  staffForgotPasswordHandler,
  adminResetPasswordHandler,
  staffLoginHandler,
} from "../controllers/authController";

const 
authRoutes = new Hono<AppBindings>();

// Public routes
/**
 * Doctor Login
 * @access Public
 * @requires email
 * @requires password
 * @returns accessToken, refreshToken
 */
authRoutes.post(
  "/doctor-login", 
  rateLimitLogin, 
  loginHandler
);
authRoutes.post(
  "/doctor-register", 
  rateLimitRegister, 
  registerHandler
);
authRoutes.post(
  "/staff-login", 
  rateLimitLogin, 
  staffLoginHandler
);
authRoutes.post(
  "/staff-forgot-password",
  rateLimitLogin,
  staffForgotPasswordHandler
);

// Protected routes

// Staff Password Reset
authRoutes.post(
  "/admin-reset-password",
  authMiddleware,
  doctorOnly,
  adminResetPasswordHandler,
);

export default authRoutes;
