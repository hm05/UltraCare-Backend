import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { staffOnly, doctorOnly } from "../middleware/role";
import {
  patientSearchHandler,
  patientChronologyHandler,
} from "../controllers/patientController";

const patientRoutes = new Hono<AppBindings>();

// Staff: search patient by name / phone when creating or reusing a case
patientRoutes.get(
  "/patients/search",
  authMiddleware,
  staffOnly,
  patientSearchHandler,
);

// Doctor: view full medical + billing chronology for a patient
patientRoutes.get(
  "/patients/:patientId/chronology",
  authMiddleware,
  doctorOnly,
  patientChronologyHandler,
);

export default patientRoutes;

