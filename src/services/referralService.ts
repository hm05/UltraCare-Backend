import { generateHtml } from "../utils/pdfExport";
import { generateReferralDashboardExcel, generateReferralDoctorExcel } from "../utils/excelExport";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import {
  users,
  referralDoctors,
  cases as casesSchema,
  activityLogs
} from "../db/schema";
import { eq, and, sql, or, isNull, gte, lte } from "drizzle-orm";
import { createOrgRepository } from "../db/repository";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const registerReferralDoctorService = async (
  env: Env,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const { doctorName, hospitalName, designation, phone, referralPercentage } = body;

    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    // Create scoped repository
    const db = createOrgRepository(profileData.organizationId, baseDb);

    const existing = await db.query.referralDoctors.findFirst({
      where: and(
        eq(referralDoctors.doctorName, doctorName),
        eq(referralDoctors.hospitalName, hospitalName)
      )
    });

    if (existing) {
      const [updated] = await db
        .update(referralDoctors)
        .set({
          designation,
          phone: phone ?? null,
          referralPercentage,
          updatedAt: new Date(),
        })
        .where(eq(referralDoctors.id, existing.id))
        .returning();

      await db.insert(activityLogs).values({
        userId: userId,
        action: "updated_referral_doctor",
        entityType: "referral_doctor",
        entityId: existing.id,
        details: { doctor_name: doctorName }
      });

      return { data: { message: "Referral doctor updated successfully", doctor: updated } };
    }

    const [inserted] = await db.insert(referralDoctors).values({
      doctorName: doctorName,
      hospitalName: hospitalName,
      designation,
      phone: phone ?? null,
      referralPercentage,
    }).returning();

    await db.insert(activityLogs).values({
      userId: userId,
      action: "created_referral_doctor",
      entityType: "referral_doctor",
      entityId: inserted.id,
      details: { doctor_name: doctorName }
    });

    return { data: { message: "Referral doctor registered successfully", doctor: inserted }, status: 201 };
  } catch (err) {
    captureServiceError(err, "registerReferralDoctorService");
    return { error: "An unexpected error occurred while registering referral doctor", status: 500 };
  }
};

export const listReferralDoctorsService = async (
  env: Env,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const doctors = await db.query.referralDoctors.findMany();

    const doctorsWithCounts = await Promise.all(
      doctors.map(async (doctor: any) => {
        const refCases = await db.query.cases.findMany({
          where: or(
            eq(casesSchema.referralDoctorId, doctor.id),
            and(
              isNull(casesSchema.referralDoctorId),
              eq(casesSchema.referredBy, doctor.doctorName || "")
            )
          ),
          columns: { amount: true }
        });

        const totalAmount = refCases.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);

        return {
          id: doctor.id,
          doctor_name: doctor.doctorName,
          hospital_name: doctor.hospitalName,
          designation: doctor.designation,
          phone: doctor.phone,
          referral_percentage: doctor.referralPercentage,
          case_count: refCases.length,
          total_amount: totalAmount,
          created_at: doctor.createdAt,
          updated_at: doctor.updatedAt,
        };
      })
    );

    doctorsWithCounts.sort((a, b) => b.case_count - a.case_count);
    return { data: { doctors: doctorsWithCounts } };
  } catch (err) {
    captureServiceError(err, "listReferralDoctorsService");
    return { error: "An unexpected error occurred while listing referral doctors", status: 500 };
  }
};

export const getReferralReportService = async (
  env: Env,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const doctor = await db.query.referralDoctors.findFirst({
      where: eq(referralDoctors.id, doctorId)
    });

    if (!doctor) return { error: "Referral doctor not found", status: 404 };

    const start = startDate ? new Date(`${startDate}T00:00:00.000+05:30`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999+05:30`) : null;

    const cases = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.referredBy, doctor.doctorName || ""),
        start ? gte(casesSchema.createdAt, start) : undefined,
        end ? lte(casesSchema.createdAt, end) : undefined
      ),
      with: {
        patient: { columns: { name: true } }
      }
    });

    const totalAmount = cases.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);
    const referralAmount = (totalAmount * Number(doctor.referralPercentage || 0)) / 100;

    const mappedPatients = cases.map((c: any) => ({
      caseNumber: c.caseNumber || "—",
      patientName: c.patient?.name || "Unknown",
      serviceType: c.serviceType,
      paymentMode: c.paymentMode,
      amount: Number(c.amount ?? 0),
      date: c.createdAt,
    }));

    return {
      data: {
        doctor: {
          id: doctor.id,
          name: doctor.doctorName,
          hospitalName: doctor.hospitalName,
          designation: doctor.designation,
          referralPercentage: doctor.referralPercentage,
        },
        dateRange: {
          startDate: startDate || "Beginning",
          endDate: endDate || "Now",
        },
        patients: mappedPatients,
        totalAmount,
        referralAmount,
        patientCount: mappedPatients.length,
      }
    };
  } catch (err) {
    captureServiceError(err, "getReferralReportService");
    return { error: "An unexpected error occurred while fetching referral report", status: 500 };
  }
};

export const exportReferralDoctorPDFService = async (
  env: Env,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ html: string; filename: string }>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const doctor = await db.query.referralDoctors.findFirst({
      where: eq(referralDoctors.id, doctorId)
    });

    if (!doctor) return { error: "Referral doctor not found", status: 404 };

    const start = startDate ? new Date(`${startDate}T00:00:00.000+05:30`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999+05:30`) : null;

    const casesData = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.referredBy, doctor.doctorName || ""),
        start ? gte(casesSchema.createdAt, start) : undefined,
        end ? lte(casesSchema.createdAt, end) : undefined
      ),
      with: {
        patient: { columns: { name: true } }
      }
    });

    const totalAmount = casesData.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);
    const referralAmount = (totalAmount * Number(doctor.referralPercentage || 0)) / 100;

    const mappedPatients = casesData.map((caseItem: any, index: number) => ({
      index: index + 1,
      caseNumber: caseItem.caseNumber || "—",
      patientName: caseItem.patient?.name || "Unknown",
      serviceType: caseItem.serviceType,
      amount: Number(caseItem.amount ?? 0),
      date: caseItem.createdAt,
    }));

    const html = generateHtml("referral-doctor-report.hbs", {
      doctorName: doctor.doctorName,
      hospitalName: doctor.hospitalName,
      designation: doctor.designation,
      referralPercentage: doctor.referralPercentage,
      dateRange: {
        startDate: startDate || new Date(0).toISOString(),
        endDate: endDate || new Date().toISOString(),
      },
      patients: mappedPatients,
      totalAmount,
      referralAmount,
    });

    return {
      data: {
        html,
        filename: `referral-${(doctor.doctorName || "").replace(/\s+/g, "-")}.pdf`,
      },
    };
  } catch (err) {
    captureServiceError(err, "exportReferralDoctorPDFService");
    return { error: "An unexpected error occurred while exporting referral PDF", status: 500 };
  }
};

export const exportReferralDoctorExcelService = async (
  env: Env,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ buffer: Buffer; filename: string }>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const doctor = await db.query.referralDoctors.findFirst({
      where: eq(referralDoctors.id, doctorId)
    });

    if (!doctor) return { error: "Referral doctor not found", status: 404 };

    const start = startDate ? new Date(`${startDate}T00:00:00.000+05:30`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999+05:30`) : null;

    const casesData = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.referredBy, doctor.doctorName || ""),
        start ? gte(casesSchema.createdAt, start) : undefined,
        end ? lte(casesSchema.createdAt, end) : undefined
      ),
      with: {
        patient: { columns: { name: true } }
      }
    });

    const totalAmount = casesData.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);
    const referralAmount = (totalAmount * Number(doctor.referralPercentage || 0)) / 100;

    const mappedPatients = casesData.map((caseItem: any, index: number) => ({
      index: index + 1,
      caseNumber: caseItem.caseNumber || "—",
      patientName: caseItem.patient?.name || "Unknown",
      serviceType: caseItem.serviceType,
      amount: Number(caseItem.amount ?? 0),
      date: caseItem.createdAt,
    }));

    const buffer = await generateReferralDoctorExcel({
      doctorName: doctor.doctorName,
      hospitalName: doctor.hospitalName,
      referralPercentage: doctor.referralPercentage,
      dateRange: {
        startDate: startDate || new Date(0).toISOString(),
        endDate: endDate || new Date().toISOString(),
      },
      patients: mappedPatients,
      totalAmount,
      referralAmount,
    });

    return {
      data: {
        buffer,
        filename: `referral-${(doctor.doctorName || "").replace(/\s+/g, "-")}.xlsx`,
      },
    };
  } catch (err) {
    captureServiceError(err, "exportReferralDoctorExcelService");
    return { error: "An unexpected error occurred while exporting referral Excel", status: 500 };
  }
};

export const exportReferralDashboardService = async (
  env: Env,
  userId: string,
  format: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ content: string | Buffer; contentType: string; filename: string }>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const doctors = await db.query.referralDoctors.findMany();

    const start = startDate ? new Date(`${startDate}T00:00:00.000+05:30`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999+05:30`) : null;

    const doctorsWithStats = await Promise.all(
      doctors.map(async (doctor: any) => {
        const casesData = await db.query.cases.findMany({
          where: and(
            eq(casesSchema.referredBy, doctor.doctorName || ""),
            start ? gte(casesSchema.createdAt, start) : undefined,
            end ? lte(casesSchema.createdAt, end) : undefined
          ),
          columns: { amount: true }
        });

        const collectionAmount = casesData.reduce((sum: number, c: any) => sum + Number(c.amount ?? 0), 0);
        const shareAmount = (collectionAmount * Number(doctor.referralPercentage || 0)) / 100;

        return {
          doctorName: doctor.doctorName,
          hospitalName: doctor.hospitalName,
          patientCount: casesData.length,
          collectionAmount,
          sharePercentage: doctor.referralPercentage,
          shareAmount,
        };
      })
    );

    doctorsWithStats.sort((a, b) => b.patientCount - a.patientCount);

    const totals = {
      totalPatients: doctorsWithStats.reduce((sum, d) => sum + d.patientCount, 0),
      totalCollection: doctorsWithStats.reduce((sum, d) => sum + d.collectionAmount, 0),
      totalShare: doctorsWithStats.reduce((sum, d) => sum + d.shareAmount, 0),
    };

    if (format === "xlsx") {
      const buffer = await generateReferralDashboardExcel(doctorsWithStats);
      return {
        data: {
          content: buffer,
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          filename: "referral-dashboard.xlsx",
        },
      };
    }

    const html = generateHtml("referral-dashboard.hbs", {
      doctors: doctorsWithStats,
      dateRange: startDate && endDate ? { startDate, endDate } : null,
      totals,
    });

    return {
      data: {
        content: html,
        contentType: "text/html; charset=utf-8",
        filename: "referral-dashboard.pdf",
      },
    };
  } catch (err) {
    captureServiceError(err, "exportReferralDashboardService");
    return { error: "An unexpected error occurred while exporting referral dashboard", status: 500 };
  }
};

export const deleteReferralDoctorService = async (
  env: Env,
  userId: string,
  doctorId: string,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const [deleted] = await db
      .delete(referralDoctors)
      .where(eq(referralDoctors.id, doctorId))
      .returning({ id: referralDoctors.id, doctor_name: referralDoctors.doctorName });

    if (!deleted) {
      return { error: "Unable to delete referral doctor", status: 500 };
    }

    await db.insert(activityLogs).values({
      userId: userId,
      action: "deleted_referral_doctor",
      entityType: "referral_doctor",
      entityId: deleted.id,
      details: { doctor_name: deleted.doctor_name }
    });

    return { data: { message: "Referral doctor deleted", doctor: deleted } };
  } catch (err) {
    captureServiceError(err, "deleteReferralDoctorService");
    return { error: "An unexpected error occurred while deleting referral doctor", status: 500 };
  }
};

export const updateReferralDoctorService = async (
  env: Env,
  userId: string,
  doctorId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const doctor = await db.query.referralDoctors.findFirst({
      where: eq(referralDoctors.id, doctorId)
    });

    if (!doctor) {
      return { error: "Referral doctor not found", status: 404 };
    }

    const updates: any = {};
    if (body.doctorName !== undefined) updates.doctorName = body.doctorName;
    if (body.hospitalName !== undefined) updates.hospitalName = body.hospitalName;
    if (body.designation !== undefined) updates.designation = body.designation;
    if (body.phone !== undefined) updates.phone = body.phone || null;
    if (body.referralPercentage !== undefined) updates.referralPercentage = body.referralPercentage;
    updates.updatedAt = new Date();

    if (Object.keys(updates).length === 0) {
      return { error: "No fields to update", status: 400 };
    }

    const [updated] = await db
      .update(referralDoctors)
      .set(updates)
      .where(eq(referralDoctors.id, doctorId))
      .returning();

    await db.insert(activityLogs).values({
      userId: userId,
      action: "updated_referral_doctor",
      entityType: "referral_doctor",
      entityId: doctorId,
      details: { doctor_name: updated.doctorName }
    });

    return { data: { message: "Referral doctor updated successfully", doctor: updated } };
  } catch (err) {
    captureServiceError(err, "updateReferralDoctorService");
    return { error: "An unexpected error occurred while updating referral doctor", status: 500 };
  }
};
