import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";

import {
  getProfile,
  createProfile,
  profilePicture,
} from "../controllers/userController";

const userRoutes = new Hono<AppBindings>();

userRoutes.use(
  "/*",
  authMiddleware
)

userRoutes.get(
  "/",
  getProfile
);

userRoutes.put(
  "/",
  createProfile
);

userRoutes.post(
  "/picture",
  profilePicture
);

export default userRoutes;
