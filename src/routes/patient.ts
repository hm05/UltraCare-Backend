import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
  patientSearch,
  patientChronology,
} from "../controllers/patientController";
import {
  getPatientDetail,
} from "../controllers/caseController";

const patientRoutes = new Hono<AppBindings>();

// All routes require authentication
patientRoutes.use(
  "/*",
  authMiddleware
);

// Search patients — now accessible by both doctor and staff
patientRoutes.get(
  "/search",
  patientSearch
);

// Get patient details
patientRoutes.get(
  "/:patientId",
  getPatientDetail
);

// Patient chronology — doctor only
patientRoutes.get(
  "/:patientId/chronology",
  doctorOnly,
  patientChronology,
);

export default patientRoutes;
