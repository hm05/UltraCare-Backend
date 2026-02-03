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
} from "../controllers/referralController";

const referral = new Hono<AppBindings>();

// Protect all referral routes with authentication and doctor role
referral.use("*", authMiddleware, doctorOnly);

// Register or update a referral doctor
referral.post("/referral/doctors", registerReferralDoctor);

// List all referral doctors (sorted by patient count)
referral.get("/referral/doctors", listReferralDoctors);

// Get referral report for a specific doctor
referral.get("/referral/doctors/:doctorId/report", getReferralReport);

// Export individual doctor PDF
referral.get("/referral/doctors/:doctorId/export/pdf", exportReferralDoctorPDF);

// Export referral dashboard summary (PDF or Excel)
referral.get("/referral/dashboard/export", exportReferralDashboard);

export default referral;
