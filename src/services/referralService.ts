import type { SupabaseClient } from "@supabase/supabase-js";
import { generateHtml } from "../utils/pdfExport";
import { generateReferralDashboardExcel, generateReferralDoctorExcel } from "../utils/excelExport";
import { captureServiceError } from "../utils/sentry";
import { getDrizzle, isDrizzleEnabled } from "../db/drizzle";
import {
  profiles,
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
  supabase: SupabaseClient,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const { doctorName, hospitalName, designation, phone, referralPercentage } = body;

      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
    }

    const { doctorName, hospitalName, designation, phone, referralPercentage } = body;
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { data: existing } = await supabase
      .from("referral_doctors")
      .select("id")
      .eq("organization_id", profile.organization_id)
      .eq("doctor_name", doctorName)
      .eq("hospital_name", hospitalName)
      .maybeSingle();

    if (existing) {
      const { data, error } = await supabase
        .from("referral_doctors")
        .update({
          designation,
          phone: phone ?? null,
          referral_percentage: referralPercentage,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select()
        .single();

      if (error) {
        captureServiceError(error, "registerReferralDoctorService", { step: "update" });
        return { error: "Unable to update referral doctor", status: 500 };
      }

      // Log activity
      await supabase.from("activity_logs").insert({
        organization_id: profile.organization_id,
        user_id: userId,
        action: "updated_referral_doctor",
        entity_type: "referral_doctor",
        entity_id: existing.id,
        details: { doctor_name: doctorName }
      });

      return { data: { message: "Referral doctor updated successfully", doctor: data } };
    }

    const { data, error } = await supabase
      .from("referral_doctors")
      .insert({
        organization_id: profile.organization_id,
        doctor_name: doctorName,
        hospital_name: hospitalName,
        designation,
        phone: phone ?? null,
        referral_percentage: referralPercentage,
      })
      .select()
      .single();

    if (error) {
      captureServiceError(error, "registerReferralDoctorService", { step: "insert" });
      return { error: "Unable to create referral doctor", status: 500 };
    }

    // Log activity
    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "created_referral_doctor",
      entity_type: "referral_doctor",
      entity_id: data.id,
      details: { doctor_name: doctorName }
    });

    return { data: { message: "Referral doctor registered successfully", doctor: data }, status: 201 };
  } catch (err) {
    captureServiceError(err, "registerReferralDoctorService");
    return { error: "An unexpected error occurred while registering referral doctor", status: 500 };
  }
};

export const listReferralDoctorsService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { data: doctors, error: doctorsError } = await supabase
      .from("referral_doctors")
      .select("*")
      .eq("organization_id", profile.organization_id);

    if (doctorsError) {
      captureServiceError(doctorsError, "listReferralDoctorsService");
      return { error: "Unable to fetch referral doctors", status: 500 };
    }

    const doctorsWithCounts = await Promise.all(
      (doctors || []).map(async (doctor) => {
        const { data: refCases, count } = await supabase
          .from("cases")
          .select("amount", { count: "exact" })
          .eq("organization_id", profile.organization_id)
          .or(`referral_doctor_id.eq.${doctor.id},and(referral_doctor_id.is.null,referred_by.eq.${doctor.doctor_name})`);

        const totalAmount = (refCases || []).reduce((sum, c) => sum + Number(c.amount ?? 0), 0);

        return {
          id: doctor.id,
          doctor_name: doctor.doctor_name,
          hospital_name: doctor.hospital_name,
          designation: doctor.designation,
          phone: doctor.phone,
          referral_percentage: doctor.referral_percentage,
          case_count: count || 0,
          total_amount: totalAmount,
          created_at: doctor.created_at,
          updated_at: doctor.updated_at,
        };
      }),
    );

    doctorsWithCounts.sort((a, b) => b.case_count - a.case_count);

    return { data: { doctors: doctorsWithCounts } };
  } catch (err) {
    captureServiceError(err, "listReferralDoctorsService");
    return { error: "An unexpected error occurred while listing referral doctors", status: 500 };
  }
};

export const getReferralReportService = async (
  supabase: SupabaseClient,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { data: doctor, error: doctorError } = await supabase
      .from("referral_doctors")
      .select("*")
      .eq("id", doctorId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (doctorError || !doctor) {
      return { error: "Referral doctor not found", status: 404 };
    }

    let casesQuery = supabase
      .from("cases")
      .select(`
        id,
        case_number,
        service_type,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          name
        )
      `)
      .eq("organization_id", profile.organization_id)
      .eq("referred_by", doctor.doctor_name);

    // Use IST (+05:30) for date range filtering to match dashboard and collection reports
    if (startDate) casesQuery = casesQuery.gte("created_at", `${startDate}T00:00:00.000+05:30`);
    if (endDate) casesQuery = casesQuery.lte("created_at", `${endDate}T23:59:59.999+05:30`);

    const { data: cases, error: casesError } = await casesQuery;

    if (casesError) {
      captureServiceError(casesError, "getReferralReportService");
      return { error: "Unable to fetch referral data", status: 500 };
    }

    const totalAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
    const referralAmount = (totalAmount * doctor.referral_percentage) / 100;

    const patients = (cases || []).map((caseItem) => {
      const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
      return {
        caseNumber: caseItem.case_number || "—",
        patientName: patientData?.name || "Unknown",
        serviceType: caseItem.service_type,
        paymentMode: caseItem.payment_mode,
        amount: caseItem.amount || 0,
        date: caseItem.created_at,
      };
    });

    return {
      data: {
        doctor: {
          id: doctor.id,
          name: doctor.doctor_name,
          hospitalName: doctor.hospital_name,
          designation: doctor.designation,
          referralPercentage: doctor.referral_percentage,
        },
        dateRange: {
          startDate: startDate || "Beginning",
          endDate: endDate || "Now",
        },
        patients,
        totalAmount,
        referralAmount,
        patientCount: patients.length,
      },
    };
  } catch (err) {
    captureServiceError(err, "getReferralReportService");
    return { error: "An unexpected error occurred while fetching referral report", status: 500 };
  }
};

export const exportReferralDoctorPDFService = async (
  supabase: SupabaseClient,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ html: string; filename: string }>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
          filename: `referral-${(doctor.doctorName || "").replace(/\s+/g, "-")}.html`,
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { data: doctor } = await supabase
      .from("referral_doctors")
      .select("*")
      .eq("id", doctorId)
      .eq("organization_id", profile.organization_id)
      .single();

    if (!doctor) {
      return { error: "Referral doctor not found", status: 404 };
    }

    let casesQuery = supabase
      .from("cases")
      .select(`
        id,
        case_number,
        service_type,
        amount,
        created_at,
        patient:patients (name)
      `)
      .eq("organization_id", profile.organization_id)
      .eq("referred_by", doctor.doctor_name);

    // Use IST (+05:30) for date range filtering to match dashboard and collection reports
    if (startDate) casesQuery = casesQuery.gte("created_at", `${startDate}T00:00:00.000+05:30`);
    if (endDate) casesQuery = casesQuery.lte("created_at", `${endDate}T23:59:59.999+05:30`);

    const { data: cases } = await casesQuery;

    const totalAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
    const referralAmount = (totalAmount * doctor.referral_percentage) / 100;

    const patients = (cases || []).map((caseItem, index) => {
      const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
      return {
        index: index + 1,
        caseNumber: caseItem.case_number || "—",
        patientName: patientData?.name || "Unknown",
        serviceType: caseItem.service_type,
        amount: caseItem.amount || 0,
        date: caseItem.created_at,
      };
    });

    const html = generateHtml("referral-doctor-report.hbs", {
      doctorName: doctor.doctor_name,
      hospitalName: doctor.hospital_name,
      designation: doctor.designation,
      referralPercentage: doctor.referral_percentage,
      dateRange: {
        startDate: startDate || new Date(0).toISOString(),
        endDate: endDate || new Date().toISOString(),
      },
      patients,
      totalAmount,
      referralAmount,
    });

    return {
      data: {
        html,
        filename: `referral-${doctor.doctor_name.replace(/\s+/g, "-")}.html`,
      },
    };
  } catch (err) {
    captureServiceError(err, "exportReferralDoctorPDFService");
    return { error: "An unexpected error occurred while exporting referral PDF", status: 500 };
  }
};

export const exportReferralDashboardService = async (
  supabase: SupabaseClient,
  userId: string,
  format: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ content: string | Buffer; contentType: string; filename: string }>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
          filename: "referral-dashboard.html",
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Unable to resolve organization", status: 500 };
    }

    const { data: doctors } = await supabase
      .from("referral_doctors")
      .select("*")
      .eq("organization_id", profile.organization_id);

    const doctorsWithStats = await Promise.all(
      (doctors || []).map(async (doctor) => {
        let casesQuery = supabase
          .from("cases")
          .select("amount", { count: "exact" })
          .eq("organization_id", profile.organization_id)
          .eq("referred_by", doctor.doctor_name);

        // Use IST (+05:30) for date range filtering to match dashboard and collection reports
        if (startDate) casesQuery = casesQuery.gte("created_at", `${startDate}T00:00:00.000+05:30`);
        if (endDate) casesQuery = casesQuery.lte("created_at", `${endDate}T23:59:59.999+05:30`);

        const { data: cases, count } = await casesQuery;

        const collectionAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
        const shareAmount = (collectionAmount * doctor.referral_percentage) / 100;

        return {
          doctorName: doctor.doctor_name,
          hospitalName: doctor.hospital_name,
          patientCount: count || 0,
          collectionAmount,
          sharePercentage: doctor.referral_percentage,
          shareAmount,
        };
      }),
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
        filename: "referral-dashboard.html",
      },
    };
  } catch (err) {
    captureServiceError(err, "exportReferralDashboardService");
    return { error: "An unexpected error occurred while exporting referral dashboard", status: 500 };
  }
};

export const deleteReferralDoctorService = async (
  supabase: SupabaseClient,
  userId: string,
  doctorId: string,
): Promise<ServiceResult<any>> => {
  try {
    const env = (supabase as any).env;
    if (isDrizzleEnabled(env)) {
      const baseDb = getDrizzle(env);
      const profileData = await baseDb.query.profiles.findFirst({
        where: eq(profiles.id, userId),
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
        details: { doctor_name: deleted.doctor_name }
      });

      return { data: { message: "Referral doctor deleted", doctor: deleted } };
    }

    // Get organization ID from user context
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .single();

    if (!profile?.organization_id) {
      return { error: "Organization not found", status: 403 };
    }

    const { data, error } = await supabase
      .from("referral_doctors")
      .delete()
      .eq("id", doctorId)
      .select("id, doctor_name")
      .single();

    if (error || !data) {
      captureServiceError(error ?? new Error("No data returned"), "deleteReferralDoctorService");
      return { error: error?.message ?? "Unable to delete referral doctor", status: 500 };
    }

    // Log activity
    await supabase.from("activity_logs").insert({
      organization_id: profile.organization_id,
      user_id: userId,
      action: "deleted_referral_doctor",
      entity_type: "referral_doctor",
      entity_id: doctorId,
      details: { doctor_name: data.doctor_name }
    });

    return { data: { message: "Referral doctor deleted", doctor: data } };
  } catch (err) {
    captureServiceError(err, "deleteReferralDoctorService");
    return { error: "An unexpected error occurred while deleting referral doctor", status: 500 };
  }
};
