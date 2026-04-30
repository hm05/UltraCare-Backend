import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
    registerReferralDoctor,
    listReferralDoctors,
    getReferralReport,
    exportReferralDoctorPDF,
    exportReferralDoctorExcel,
    exportReferralDashboard,
    deleteReferralDoctor,
    updateReferralDoctor,
} from "../controllers/referralController";

const referralRoutes = new Hono<AppBindings>();

// All routes require authentication + doctor role
referralRoutes.use(
    "/*",
    authMiddleware
);

referralRoutes.get(
    "/doctors",
    doctorOnly,
    listReferralDoctors
);

referralRoutes.post(
    "/doctors",
    doctorOnly,
    registerReferralDoctor
);

referralRoutes.delete(
    "/doctors/:doctorId",
    doctorOnly,
    deleteReferralDoctor,
);

referralRoutes.put(
    "/doctors/:doctorId",
    doctorOnly,
    updateReferralDoctor,
);

referralRoutes.get(
    "/doctors/:doctorId/report",
    doctorOnly,
    getReferralReport,
);

referralRoutes.get(
    "/doctors/:doctorId/export/pdf",
    doctorOnly,
    exportReferralDoctorPDF,
);

referralRoutes.get(
    "/doctors/:doctorId/export/excel",
    doctorOnly,
    exportReferralDoctorExcel,
);

referralRoutes.get(
    "/dashboard/export",
    doctorOnly,
    exportReferralDashboard,
);

export default referralRoutes;
