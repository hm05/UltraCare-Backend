import { Hono } from "hono";
import { getOrganizationLogsHandler } from "../controllers/logController";
import { authMiddleware } from "../middleware/auth";

const logRouter = new Hono();

logRouter.get(
    "/",
    authMiddleware,
    getOrganizationLogsHandler
);

export default logRouter;
