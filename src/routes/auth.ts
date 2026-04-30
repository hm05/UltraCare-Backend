import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { rateLimitLogin, rateLimitRegister } from "../middleware/rateLimit";
import { doctorOnly } from "../middleware/role";
import {
  login,
  register,
  staffForgotPassword,
  adminResetPassword,
  staffLogin,
  logout,
  refreshToken,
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
  login
);
authRoutes.post(
  "/doctor-register", 
  rateLimitRegister, 
  register
);
authRoutes.post(
  "/staff-login", 
  rateLimitLogin, 
  staffLogin
);
authRoutes.post(
  "/staff-forgot-password",
  rateLimitLogin,
  staffForgotPassword
);
authRoutes.post(
  "/refresh",
  refreshToken
);

// Protected routes

// Staff Password Reset
authRoutes.post(
  "/admin-reset-password",
  authMiddleware,
  doctorOnly,
  adminResetPassword,
);

// Logout (authenticated users)
authRoutes.post(
  "/logout",
  authMiddleware,
  logout,
);

export default authRoutes;