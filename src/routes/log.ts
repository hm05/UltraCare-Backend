import { Hono } from "hono";
import { getOrganizationLogs } from "../controllers/logController";
import { authMiddleware } from "../middleware/auth";

const logRouter = new Hono();

logRouter.get(
    "/",
    authMiddleware,
    getOrganizationLogs
);

export default logRouter;
