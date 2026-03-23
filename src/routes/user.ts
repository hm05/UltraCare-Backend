import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";

import {
  getProfileHandler,
  createProfileHandler,
  profilePictureHandler,
} from "../controllers/userController";

const userRoutes = new Hono<AppBindings>();

userRoutes.use(
  "/*",
  authMiddleware
)

userRoutes.get(
  "/",
  getProfileHandler
);

userRoutes.put(
  "/",
  createProfileHandler
);

userRoutes.post(
  "/picture",
  profilePictureHandler
);

export default userRoutes;
