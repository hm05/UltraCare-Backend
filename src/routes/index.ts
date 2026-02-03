import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import authRoutes from "./auth";
import userRoutes from "./user";
import caseRoutes from "./case";
import patientRoutes from "./patient";
import organizationRoutes from "./organization";
import dashboardRoutes from "./dashboard";
import referralRoutes from "./referral";
import collectionRoutes from "./collection";

const api = new Hono<AppBindings>();

api.route("/", authRoutes);
api.route("/", userRoutes);
api.route("/", caseRoutes);
api.route("/", patientRoutes);
api.route("/", organizationRoutes);
api.route("/", dashboardRoutes);
api.route("/", referralRoutes);
api.route("/", collectionRoutes);

export default api;

