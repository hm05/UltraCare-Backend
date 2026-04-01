import { Hono } from "hono";
import { submitContact } from "../controllers/contactController";

const contactRoutes = new Hono();

// Public endpoint - no auth required
contactRoutes.post(
    "/contact",
    submitContact
);

export default contactRoutes;
