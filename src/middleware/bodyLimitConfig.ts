import { bodyLimit } from "hono/body-limit";
import type { Hono } from "hono";
import type { AppBindings } from "../types/app";

/**
 * Middleware for upload routes: 25 MB body limit
 * Apply this middleware to all upload route files
 * 
 * Usage in route files:
 *   uploadRoutes.use("/*", authMiddleware, applyUploadBodyLimit);
 */
export const applyUploadBodyLimit = bodyLimit({
  maxSize: 25 * 1024 * 1024, // 25 MB for medical images and documents
  onError: (c) => c.json({ error: "Upload file too large. Maximum size is 25 MB." }, 413),
});

/**
 * Configure general request body size limit for the application
 * Called in app.ts for all non-upload routes (10 MB limit)
 * 
 * Must be called after CORS middleware and before route mounting.
 */
export const configureGeneralBodyLimit = (app: Hono<AppBindings>): void => {
  // General request body limit to prevent memory exhaustion
  app.use("/api/*", bodyLimit({
    maxSize: 10 * 1024 * 1024, // 10 MB for general API requests
    onError: (c) => c.json({ error: "Request body too large. Maximum size is 10 MB." }, 413),
  }));
};
