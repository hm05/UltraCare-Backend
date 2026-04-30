import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { users, cases as casesSchema, patients as patientsSchema } from "../db/schema";
import { eq, and, ilike, or, desc } from "drizzle-orm";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

export const patientSearchService = async (
  env: Env,
  userId: string,
  params: { q?: string; phone?: string; caseNumber?: string },
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);
    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const { q, phone, caseNumber } = params;

    if (caseNumber) {
      const caseResults = await db.query.cases.findMany({
        where: and(
          ilike(casesSchema.caseNumber, `%${caseNumber}%`),
          eq(casesSchema.organizationId, profileData.organizationId),
          eq(casesSchema.isDeleted, false)
        ),
        with: {
          patient: {
            columns: {
              id: true, name: true, sex: true, ageYears: true, ageMonths: true, phone: true,
              addressLine1: true, city: true, guardianName: true
            }
          }
        },
        orderBy: [desc(casesSchema.createdAt)],
        limit: 20
      });

      const mappedResults = caseResults.map((c: any) => ({
        id: c.id,
        case_number: c.caseNumber,
        service_type: c.serviceType,
        amount: c.amount,
        payment_mode: c.paymentMode,
        created_at: c.createdAt,
        is_deleted: c.isDeleted,
        patient: c.patient ? {
          id: c.patient.id,
          name: c.patient.name,
          sex: c.patient.sex,
          age_years: c.patient.ageYears,
          age_months: c.patient.ageMonths,
          phone: c.patient.phone,
          address_line_1: c.patient.addressLine1,
          city: c.patient.city,
          guardian_name: c.patient.guardianName
        } : null
      }));

      return { data: { results: mappedResults, searchType: "caseNumber" } };
    }

    let whereClause: any = eq(patientsSchema.organizationId, profileData.organizationId);
    if (q) {
      whereClause = and(whereClause, ilike(patientsSchema.name, `%${q}%`));
    }
    if (phone) {
      whereClause = and(whereClause, or(
        ilike(patientsSchema.phone, `%${phone}%`),
        ilike(patientsSchema.alternatePhone, `%${phone}%`)
      ));
    }

    const patientsData = await db.query.patients.findMany({
      where: whereClause,
      columns: {
        id: true, name: true, sex: true, ageYears: true, ageMonths: true,
        phone: true, addressLine1: true, city: true, guardianName: true, createdAt: true
      },
      orderBy: [desc(patientsSchema.createdAt)],
      limit: 20
    });

    const mappedPatients = patientsData.map((p: any) => ({
      id: p.id,
      name: p.name,
      sex: p.sex,
      age_years: p.ageYears,
      age_months: p.ageMonths,
      phone: p.phone,
      address_line_1: p.addressLine1,
      city: p.city,
      guardian_name: p.guardianName,
      created_at: p.createdAt
    }));

    return { data: { results: mappedPatients, searchType: q ? "name" : "phone" } };
  } catch (err) {
    captureServiceError(err, "patientSearchService");
    return { error: "An unexpected error occurred while searching patients", status: 500 };
  }
};

export const patientChronologyService = async (
  env: Env,
  userId: string,
  patientId: string,
): Promise<ServiceResult<any>> => {
  try {
    const db = getDrizzle(env);

    const profileData = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const patientData = await db.query.patients.findFirst({
      where: and(
        eq(patientsSchema.id, patientId),
        eq(patientsSchema.organizationId, profileData.organizationId)
      )
    });

    if (!patientData) {
      return { error: "Patient not found", status: 404 };
    }

    const casesData = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.patientId, patientId),
        eq(casesSchema.organizationId, profileData.organizationId),
        eq(casesSchema.isDeleted, false)
      ),
      with: {
        reports: {
          columns: { id: true, type: true, content: true, description: true, imageUrl: true, createdAt: true }
        },
        attachments: {
          columns: { id: true, fileUrl: true, fileName: true, fileSize: true, contentType: true, uploadedAt: true }
        }
      },
      orderBy: [desc(casesSchema.createdAt)]
    });

    const medicalHistory = patientData.medicalHistory as any || {};

    const mappedPatient = {
      id: patientData.id,
      name: patientData.name,
      sex: patientData.sex,
      date_of_birth: patientData.dateOfBirth,
      age_years: patientData.ageYears,
      age_months: patientData.ageMonths,
      address_line_1: patientData.addressLine1,
      address_line_2: patientData.addressLine2,
      address_line_3: patientData.addressLine3,
      area: patientData.area,
      city: patientData.city,
      pincode: patientData.pincode,
      guardian_name: patientData.guardianName,
      phone: patientData.phone,
      alternate_phone: patientData.alternatePhone,
      number_of_boys: medicalHistory.numberOfBoys,
      number_of_girls: medicalHistory.numberOfGirls,
      lmp: medicalHistory.lmp,
      pregnancy_weeks: medicalHistory.pregnancyWeeks,
      pregnancy_days: medicalHistory.pregnancyDays,
      created_at: patientData.createdAt,
      updated_at: patientData.updatedAt,
    };

    const mappedCases = casesData.map((c: any) => ({
      id: c.id,
      case_number: c.caseNumber,
      service_type: c.serviceType,
      referred_by: c.referredBy,
      attending_staff_id: c.attendingStaffId,
      amount: c.amount,
      payment_mode: c.paymentMode,
      created_at: c.createdAt,
      case_reports: c.reports ? c.reports.map((r: any) => ({
        id: r.id,
        type: r.type,
        content: r.content,
        description: r.description,
        image_url: r.imageUrl,
        created_at: r.createdAt,
        report_documents: []
      })) : [],
      report_documents: c.attachments ? c.attachments.map((d: any) => ({
        id: d.id,
        file_url: d.fileUrl,
        file_name: d.fileName,
        file_size: d.fileSize,
        content_type: d.contentType,
        uploaded_at: d.uploadedAt
      })) : []
    }));

    return { data: { patient: mappedPatient, cases: mappedCases } };
  } catch (err) {
    captureServiceError(err, "patientChronologyService");
    return { error: "An unexpected error occurred while fetching patient chronology", status: 500 };
  }
};