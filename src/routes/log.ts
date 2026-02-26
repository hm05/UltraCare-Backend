import { Hono } from "hono";
import { getOrganizationLogsHandler } from "../controllers/logController";
import { authMiddleware } from "../middleware/auth";

const logRouter = new Hono();

// All Log routes require authentication
logRouter.use("*", authMiddleware);

logRouter.get("/", getOrganizationLogsHandler);

export default logRouter;
