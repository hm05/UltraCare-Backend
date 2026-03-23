import { Hono } from "hono";
import { submitContactHandler } from "../controllers/contactController";

const contactRoutes = new Hono();

// Public endpoint - no auth required
contactRoutes.post(
    "/contact",
    submitContactHandler
);

export default contactRoutes;
