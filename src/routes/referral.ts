import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
    registerReferralDoctor,
    listReferralDoctors,
    getReferralReport,
    exportReferralDoctorPDF,
    exportReferralDashboard,
    deleteReferralDoctor,
} from "../controllers/referralController";

const referralRoutes = new Hono<AppBindings>();

// All routes require authentication + doctor role
referralRoutes.use("/*", authMiddleware);

referralRoutes.post("/referral/doctors", doctorOnly, registerReferralDoctor);
referralRoutes.get("/referral/doctors", doctorOnly, listReferralDoctors);
referralRoutes.get(
    "/referral/doctors/:doctorId/report",
    doctorOnly,
    getReferralReport,
);
referralRoutes.get(
    "/referral/doctors/:doctorId/export/pdf",
    doctorOnly,
    exportReferralDoctorPDF,
);
referralRoutes.delete(
    "/referral/doctors/:doctorId",
    doctorOnly,
    deleteReferralDoctor,
);
referralRoutes.get(
    "/referral/dashboard/export",
    doctorOnly,
    exportReferralDashboard,
);

export default referralRoutes;
