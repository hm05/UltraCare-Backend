import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import {
  users,
  organizations,
  cases as casesSchema,
  patients as patientsSchema,
  organizationSettings,
  activityLogs,
  caseReports,
  reportAttachments,
  visits as visitsSchema,
  staff
} from "../db/schema";
import { eq, and, desc, sql, ilike, gte, lte, or, isNull } from "drizzle-orm";
import { createOrgRepository, withOrgFilter } from "../db/repository";

/**
 * Generate a sequential, organization-specific case number (e.g., ABC-101, ABC-102...)
 */
async function generateCaseNumber(env: Env, organizationId: string): Promise<string> {
  try {
    const db = getDrizzle(env);
    let orgPrefix = "UC";

    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, organizationId),
      columns: { name: true }
    });
    if (org?.name) {
      const words = String(org.name).split(/\s+/).filter(Boolean);
      const initials = words.map((w: string) => w[0]?.toUpperCase() ?? "").join("");
      const sanitized = (initials || org.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3)).toUpperCase();
      if (sanitized) orgPrefix = sanitized;
    }

    let maxNum = 100;
    const orgDb = createOrgRepository(organizationId, db);
    const results = await orgDb.query.cases.findMany({
      columns: { caseNumber: true }
    });
    for (const row of results) {
      if (!row.caseNumber) continue;
      const cleanStr = String(row.caseNumber).replace(/[^0-9]/g, "");
      const num = parseInt(cleanStr, 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }

    return `${orgPrefix}-${maxNum + 1}`;
  } catch (err) {
    captureServiceError(err, "generateCaseNumber");
    throw err;
  }
}

/** Convert a string/Date input to a Date object, or null if empty/invalid */
function toSafeDate(val: string | Date | null | undefined): Date | null {
  if (!val) return null;
  const d = new Date(val as any);
  return isNaN(d.getTime()) ? null : d;
}

export const createCaseService = async (
  env: Env,
  userId: string,
  body: any,
) => {
  try {
    const baseDb = getDrizzle(env);

      // ── Resolve profile ────────────────────────────────────────────────────
      const profileData = await baseDb.query.users.findFirst({
        where: eq(users.id, userId),
        columns: { organizationId: true, role: true }
      });

      if (!profileData?.organizationId) {
        return { error: "Unable to resolve organization", status: 500 };
      }

      // Create scoped repository
      const db = createOrgRepository(profileData.organizationId, baseDb);

      const allowedRoles = ["doctor", "staff", "admin"];
      if (!allowedRoles.includes(profileData.role || "")) {
        return { error: "Forbidden", status: 403 };
      }

      const {
        patientId,
        patient,
        serviceType,
        referredBy,
        attendingStaff,
        amount,
        paymentMode,
        caseDate,
      } = body;

      let finalPatientId = patientId ?? null;

      // ── Handle Patient ─────────────────────────────────────────────────────
      if (!finalPatientId && patient) {
        try {
          const lmpDate = toSafeDate(patient.lmp);
          const caseDateObj = toSafeDate(caseDate) || new Date();
          let pw = patient.pregnancyWeeks ?? null;
          let pd = patient.pregnancyDays ?? null;

          if (lmpDate) {
            const diffTime = caseDateObj.getTime() - lmpDate.getTime();
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays >= 0) {
              pw = Math.floor(diffDays / 7);
              pd = diffDays % 7;
            }
          }

          const [newPatient] = await db.insert(patientsSchema).values({
            name: patient.name,
            sex: patient.sex,
            dateOfBirth: toSafeDate(patient.dateOfBirth),
            ageYears: patient.ageYears ?? null,
            ageMonths: patient.ageMonths ?? null,
            addressLine1: patient.addressLine1,
            addressLine2: patient.addressLine2 ?? null,
            addressLine3: patient.addressLine3 ?? null,
            area: patient.area ?? null,
            city: patient.city ?? null,
            pincode: patient.pincode ?? null,
            guardianName: patient.guardianName,
            phone: patient.phone,
            alternatePhone: patient.alternatePhone ?? null,
            medicalHistory: {
              numberOfBoys: patient.numberOfBoys ?? null,
              numberOfGirls: patient.numberOfGirls ?? null,
              lmp: lmpDate ? lmpDate.toISOString() : null,
              pregnancyWeeks: pw,
              pregnancyDays: pd,
            }
          }).returning({ id: patientsSchema.id });
          finalPatientId = newPatient.id;
        } catch (pErr) {
          captureServiceError(pErr, "createCaseService", { step: "patientInsertDrizzle" });
          return { error: "Unable to create patient", status: 500 };
        }
      }

      if (!finalPatientId) {
        return { error: "Unable to determine patient for this case", status: 400 };
      }

      // ── Handle Pricing ─────────────────────────────────────────────────────
      let finalAmount = amount ?? null;
      if (finalAmount === null) {
        const orgSettings = await db.query.organizationSettings.findFirst();

        if (!orgSettings) {
          return { error: "Organization pricing settings not configured", status: 500 };
        }

        switch (serviceType) {
          case "X-Ray": finalAmount = (orgSettings.servicesPricing as any)?.xrayPrice ?? null; break;
          case "C.T.": finalAmount = (orgSettings.servicesPricing as any)?.ctPrice ?? null; break;
          case "M.R.I.": finalAmount = (orgSettings.servicesPricing as any)?.mriPrice ?? null; break;
          case "Sonography": finalAmount = (orgSettings.servicesPricing as any)?.sonographyPrice ?? null; break;
          case "Obs. Sonography": finalAmount = (orgSettings.servicesPricing as any)?.obsSonographyPrice ?? null; break;
          case "N.A.": finalAmount = 0; break;
        }

        if (finalAmount === null) {
          return { error: "No default price configured for this service type.", status: 400 };
        }
      }

      // ── Create Case (with retry for case number collision) ─────────────────
      let newCaseResult: any = null;
      let lastError: any = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const caseNumber = await generateCaseNumber(env, profileData.organizationId);
          const createdAtDate = toSafeDate(caseDate) || new Date();

          // attendingStaff is now always a UUID sent from the frontend select dropdown
          const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          const attendingStaffId: string | null =
            (attendingStaff && UUID_RE.test(attendingStaff)) ? attendingStaff : null;

          const [inserted] = await baseDb.insert(casesSchema).values({
            caseNumber,
            organizationId: profileData.organizationId,
            patientId: finalPatientId,
            serviceType: serviceType || null,
            referredBy: referredBy || null,
            attendingStaffId,
            amount: finalAmount !== null ? String(finalAmount) : null,
            paymentMode: paymentMode || null,
            createdAt: createdAtDate,
            createdByUserId: userId,
          }).returning();

          newCaseResult = {
            message: "Case created successfully",
            case: {
              id: inserted.id,
              case_number: inserted.caseNumber,
              organization_id: inserted.organizationId,
              patient_id: inserted.patientId,
              service_type: inserted.serviceType,
              referred_by: inserted.referredBy,
              attending_staff_id: inserted.attendingStaffId,
              amount: inserted.amount,
              payment_mode: inserted.paymentMode,
              created_at: inserted.createdAt,
            }
          };

          // Log activity
          await baseDb.insert(activityLogs).values({
            organizationId: profileData.organizationId,
            userId,
            action: "created_case",
            entityType: "case",
            entityId: inserted.id,
            details: { caseNumber: inserted.caseNumber }
          }).catch(() => {}); // non-critical

          break; // success
        } catch (insertErr: any) {
          lastError = insertErr;
          if (insertErr?.code === "23505") continue; // unique collision, retry
          throw insertErr;
        }
      }

      if (!newCaseResult) {
        captureServiceError(lastError, "createCaseService", { step: "caseInsert" });
        return { error: "Unable to create case after retries", status: 500 };
      }

      return { data: newCaseResult };
  } catch (err) {
    captureServiceError(err, "createCaseService");
    return { error: "An unexpected error occurred while creating the case", status: 500 };
  }
};

export const editCaseService = async (
  env: Env,
  userId: string,
  caseId: string,
  body: any,
) => {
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

      const updates: any = {};
      if (body.serviceType) updates.serviceType = body.serviceType;
      if (body.referredBy) updates.referredBy = body.referredBy;
      if (body.attendingStaff !== undefined) updates.attendingStaff = body.attendingStaff;
      if (body.amount !== undefined) updates.amount = body.amount;
      if (body.paymentMode) updates.paymentMode = body.paymentMode;

      if (Object.keys(updates).length === 0) {
        return { error: "No fields to update", status: 400 };
      }

      const [updatedCase] = await db
        .update(casesSchema)
        .set(updates)
        .where(and(
          eq(casesSchema.id, caseId),
          eq(casesSchema.isDeleted, false)
        ))
        .returning({
          id: casesSchema.id,
          case_number: casesSchema.caseNumber,
          service_type: casesSchema.serviceType,
          referred_by: casesSchema.referredBy,
          attending_staff_id: casesSchema.attendingStaffId,
          amount: casesSchema.amount,
          payment_mode: casesSchema.paymentMode,
          created_at: casesSchema.createdAt
        });

      if (!updatedCase) {
        return { error: "Unable to update case", status: 500 };
      }

      await db.insert(activityLogs).values({
        userId: userId,
        action: "edited_case",
        entityType: "case",
        entityId: caseId,
        details: { updates: Object.keys(updates) }
      });

      return { data: updatedCase };
  } catch (err) {
    captureServiceError(err, "editCaseService");
    return { error: "An unexpected error occurred while editing the case", status: 500 };
  }
};

export const deleteCaseService = async (
  env: Env,
  userId: string,
  caseId: string,
) => {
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

    const [deletedCase] = await db
      .update(casesSchema)
      .set({ isDeleted: true })
      .where(eq(casesSchema.id, caseId))
      .returning({ id: casesSchema.id, case_number: casesSchema.caseNumber });

    if (!deletedCase) {
      return { error: "Unable to delete case", status: 500 };
    }

    return { data: deletedCase };
  } catch (err) {
    captureServiceError(err, "deleteCaseService");
    return { error: "An unexpected error occurred while deleting the case", status: 500 };
  }
};

export const logVisitService = async (
  env: Env,
  userId: string,
  caseId: string,
  body: any,
) => {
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

    const { visitDate, reason, attendingStaffId, clinicalNotes, amount, paymentMode } = body;

    const existingCase = await db.query.cases.findFirst({
      where: eq(casesSchema.id, caseId),
      columns: { id: true }
    });

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const effectiveVisitDate = visitDate ? new Date(visitDate) : new Date();

    const [visit] = await db.insert(visitsSchema).values({
      caseId,
      organizationId: profileData.organizationId,
      visitDate: effectiveVisitDate,
      reason: reason || null,
      attendingStaffId: attendingStaffId || null,
      clinicalNotes: clinicalNotes || null,
      amount: amount !== undefined ? String(amount) : null,
      paymentMode: paymentMode || null,
      createdByUserId: userId,
    }).returning({
      id: sql<string>`id`,
      case_id: sql<string>`case_id`,
      organization_id: sql<string>`organization_id`,
      visit_date: sql<Date>`visit_date`,
      reason: sql<string | null>`reason`,
      attending_staff_id: sql<string | null>`attending_staff_id`,
      clinical_notes: sql<string | null>`clinical_notes`,
      amount: sql<string | null>`amount`,
      payment_mode: sql<string | null>`payment_mode`,
      created_by_user_id: sql<string | null>`created_by_user_id`,
      created_at: sql<Date>`created_at`
    });

    if (!visit) {
      return { error: "Unable to log visit", status: 500 };
    }

    await baseDb.insert(activityLogs).values({
      organizationId: profileData.organizationId,
      userId,
      action: "logged_visit",
      entityType: "case",
      entityId: caseId,
      details: { visit_date: effectiveVisitDate.toISOString(), reason }
    }).catch(() => {});

    return { data: visit };
  } catch (err) {
    captureServiceError(err, "logVisitService");
    return { error: "An unexpected error occurred while logging the visit", status: 500 };
  }
};

export const createReportService = async (
  env: Env,
  userId: string,
  caseId: string,
  body: any,
) => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const existingCase = await db.query.cases.findFirst({
      where: eq(casesSchema.id, caseId),
      columns: { id: true }
    });

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const { type, content, description, imageUrl, reportType } = body;
    const finalDescription = reportType ? (description ? `${reportType}: ${description}` : reportType) : (description ?? null);
    const finalType = type || "other";

    const [report] = await db.insert(caseReports).values({
      caseId,
      type: finalType,
      content: content ?? null,
      description: finalDescription,
      imageUrl: imageUrl ?? null,
    }).returning({
      id: sql<string>`id`,
      case_id: sql<string>`case_id`,
      type: sql<string>`type`,
      content: sql<string | null>`content`,
      description: sql<string | null>`description`,
      image_url: sql<string | null>`image_url`,
      created_at: sql<Date>`created_at`
    });

    if (!report) {
      return { error: "Unable to add report", status: 500 };
    }

    await db.insert(activityLogs).values({
      organizationId: profileData.organizationId,
      userId: userId,
      action: "added_report",
      entityType: "case",
      entityId: caseId,
      details: { report_type: finalType, description: finalDescription }
    });

    return { data: report };
  } catch (err) {
    captureServiceError(err, "createReportService");
    return { error: "An unexpected error occurred while creating the report", status: 500 };
  }
};

export const getDailyCasesService = async (
  env: Env,
  userId: string,
  dateStr: string,
) => {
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

    // Use IST (+05:30) for daily case queries
    const start = new Date(dateStr + "T00:00:00.000+05:30");
    const end = new Date(dateStr + "T23:59:59.999+05:30");

    const results = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.isDeleted, false),
        gte(casesSchema.createdAt, start),
        lte(casesSchema.createdAt, end)
      ),
      with: {
        patient: {
          columns: {
            id: true, name: true, sex: true, ageYears: true, ageMonths: true, phone: true,
            addressLine1: true, city: true, guardianName: true
          }
        },
        attendingStaff: { columns: { id: true, firstName: true, lastName: true } }
      },
      orderBy: [desc(casesSchema.createdAt)]
    });

    const mapped = results.map((c: any) => ({
      id: c.id,
      case_number: c.caseNumber,
      patient_id: c.patientId,
      service_type: c.serviceType,
      referred_by: c.referredBy,
      attending_staff_id: c.attendingStaffId,
      attending_staff_name: c.attendingStaff
        ? `${c.attendingStaff.firstName ?? ''} ${c.attendingStaff.lastName ?? ''}`.trim()
        : null,
      amount: c.amount,
      payment_mode: c.paymentMode,
      created_at: c.createdAt,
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

    return { data: mapped };
  } catch (err) {
    captureServiceError(err, "getDailyCasesService");
    return { error: "An unexpected error occurred while fetching daily cases", status: 500 };
  }
};

export const getDailyRevisitsService = async (
  env: Env,
  userId: string,
  dateStr: string,
) => {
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

    // Use IST (+05:30) for daily visit queries
    const start = new Date(dateStr + "T00:00:00.000+05:30");
    const end = new Date(dateStr + "T23:59:59.999+05:30");

    const results = await db.query.visits.findMany({
      where: and(
        gte(visitsSchema.visitDate, start),
        lte(visitsSchema.visitDate, end)
      ),
      with: {
        case: {
          with: {
            patient: {
              columns: {
                id: true, name: true, phone: true,
              }
            }
          }
        },
        attendingStaff: { columns: { id: true, firstName: true, lastName: true } }
      },
      orderBy: [desc(visitsSchema.visitDate)]
    });

    const mapped = results.map((v: any) => ({
      id: v.id,
      visit_date: v.visitDate,
      reason: v.reason,
      clinical_notes: v.clinicalNotes,
      attending_staff_id: v.attendingStaffId,
      attending_staff_name: v.attendingStaff
        ? `${v.attendingStaff.firstName ?? ''} ${v.attendingStaff.lastName ?? ''}`.trim()
        : null,
      amount: v.amount,
      payment_mode: v.paymentMode,
      created_at: v.createdAt,
      case: v.case ? {
        id: v.case.id,
        case_number: v.case.caseNumber,
        patient: v.case.patient ? {
          id: v.case.patient.id,
          name: v.case.patient.name,
          phone: v.case.patient.phone,
        } : null
      } : null
    }));

    return { data: { count: mapped.length, visits: mapped } };
  } catch (err) {
    captureServiceError(err, "getDailyRevisitsService");
    return { error: "An unexpected error occurred while fetching daily revisits", status: 500 };
  }
};

export const getCaseDetailService = async (
  env: Env,
  userId: string,
  caseId: string,
) => {
  try {
    const baseDb = getDrizzle(env);
    const profileData = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!profileData?.organizationId) {
      return { error: "Organization not found", status: 403 };
    }

    const db = createOrgRepository(profileData.organizationId, baseDb);

    const caseDataResult = await db.query.cases.findFirst({
      where: eq(casesSchema.id, caseId),
      with: {
        patient: true,
        organization: true,
        attendingStaff: { columns: { id: true, firstName: true, lastName: true } },
        createdByUser: { columns: { username: true } },
      },
    });

    if (!caseDataResult) {
      return { error: "Case not found", status: 404 };
    }

    const patient = caseDataResult.patient;
    const mappedCase = {
      id: caseDataResult.id,
      case_number: caseDataResult.caseNumber,
      patient_id: caseDataResult.patientId,
      service_type: caseDataResult.serviceType,
      referred_by: caseDataResult.referredBy,
      attending_staff_id: caseDataResult.attendingStaffId,
      attending_staff_name: caseDataResult.attendingStaff
        ? `${caseDataResult.attendingStaff.firstName ?? ''} ${caseDataResult.attendingStaff.lastName ?? ''}`.trim()
        : null,
      amount: caseDataResult.amount,
      payment_mode: caseDataResult.paymentMode,
      referral_doctor_id: caseDataResult.referralDoctorId,
      form_f_generated: caseDataResult.formFGenerated,
      form_f_generated_at: caseDataResult.formFGeneratedAt,
      form_f_generated_by: caseDataResult.formFGeneratedBy,
      created_by_user_id: caseDataResult.createdByUserId,
      created_by_username: caseDataResult.createdByUser?.username || null,
      created_at: caseDataResult.createdAt,
      updated_at: caseDataResult.updatedAt,
      patient: patient ? {
        id: patient.id,
        name: patient.name,
        sex: patient.sex,
        age_years: patient.ageYears,
        age_months: patient.ageMonths,
        phone: patient.phone,
        address_line_1: patient.addressLine1,
        city: patient.city,
        guardian_name: patient.guardianName,
        area: patient.area,
        pincode: patient.pincode
      } : null
    };

    if (profileData.role === "doctor" || profileData.role === "staff") {
      await db.insert(activityLogs).values({
        userId: userId,
        action: "viewed_case",
        entityType: "case",
        entityId: caseId,
        organizationId: profileData.organizationId,
        details: { case_number: caseDataResult.caseNumber }
      }).catch(() => {});
    }

    const reports = await db.query.caseReports.findMany({
      where: eq(caseReports.caseId, caseId),
      orderBy: [desc(caseReports.createdAt)]
    });

    const visits = await db.query.visits.findMany({
      where: eq(visitsSchema.caseId, caseId),
      with: {
        attendingStaff: { columns: { id: true, firstName: true, lastName: true } },
        createdBy: { columns: { username: true } }
      },
      orderBy: [desc(visitsSchema.visitDate)]
    });

    const documents = await db.query.reportAttachments.findMany({
      where: eq(reportAttachments.caseId, caseId),
      orderBy: [desc(reportAttachments.createdAt)]
    });

    return {
      data: {
        case: mappedCase,
        reports: reports.map((r: any) => ({
          id: r.id, description: r.description, image_url: r.imageUrl, created_at: r.createdAt, updated_at: r.updatedAt
        })),
        visits: visits.map((v: any) => ({
          id: v.id,
          visit_date: v.visitDate,
          reason: v.reason,
          attending_staff_id: v.attendingStaffId,
          attending_staff_name: v.attendingStaff
            ? `${v.attendingStaff.firstName ?? ''} ${v.attendingStaff.lastName ?? ''}`.trim()
            : null,
          clinical_notes: v.clinicalNotes,
          amount: v.amount,
          payment_mode: v.paymentMode,
          created_by_username: v.createdBy?.username || null,
          created_at: v.createdAt
        })),
        documents: documents.map((d: any) => ({
          id: d.id, case_id: d.caseId, file_url: d.fileUrl, file_name: d.fileName, file_type: d.contentType, notes: d.notes, created_at: d.createdAt
        }))
      }
    };
  } catch (err) {
    captureServiceError(err, "getCaseDetailService");
    return { error: "An unexpected error occurred while fetching the case", status: 500 };
  }
};

export const getPatientDetailService = async (
  env: Env,
  userId: string,
  patientId: string,
) => {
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

    const patient = await db.query.patients.findFirst({
      where: eq(patientsSchema.id, patientId),
    });

    if (!patient) {
      return { error: "Patient not found", status: 404 };
    }

    return { data: { patient } };
  } catch (err) {
    captureServiceError(err, "getPatientDetailService");
    return { error: "An unexpected error occurred while fetching the patient", status: 500 };
  }
};

export const listAllCasesService = async (
  env: Env,
  userId: string,
  q: string,
  page: number,
  limit: number,
  patientId?: string,
) => {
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
    const offset = (page - 1) * limit;

    // If searching, also find matching patient IDs
    let matchingPatientIds: string[] = [];
    if (q) {
      const matchingPatients = await db.query.patients.findMany({
        where: ilike(patientsSchema.name, `%${q}%`),
        columns: { id: true }
      });
      matchingPatientIds = matchingPatients.map((p: any) => p.id);
    }

    const baseWhere = and(
      eq(casesSchema.isDeleted, false),
      q ? or(
        ilike(casesSchema.caseNumber, `%${q}%`),
        matchingPatientIds.length > 0 ? sql`${casesSchema.patientId} IN (${sql.join(matchingPatientIds, sql`, `)})` : undefined
      ) : undefined,
      patientId ? eq(casesSchema.patientId, patientId) : undefined
    );

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(casesSchema)
      .where(withOrgFilter(casesSchema, profileData.organizationId, baseWhere));

    const caseResults = await db.query.cases.findMany({
      where: and(
        eq(casesSchema.isDeleted, false),
        q ? or(
          ilike(casesSchema.caseNumber, `%${q}%`),
          matchingPatientIds.length > 0 ? sql`${casesSchema.patientId} IN (${sql.join(matchingPatientIds, sql`, `)})` : undefined
        ) : undefined,
        patientId ? eq(casesSchema.patientId, patientId) : undefined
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
      limit: limit,
      offset: offset
    });

    const mappedCases = caseResults.map((c: any) => ({
      id: c.id,
      case_number: c.caseNumber,
      patient_id: c.patientId,
      service_type: c.serviceType,
      referred_by: c.referredBy,
      attending_staff_id: c.attendingStaffId,
      amount: c.amount,
      payment_mode: c.paymentMode,
      created_at: c.createdAt,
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

    return {
      data: {
        cases: mappedCases,
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
      }
    };
  } catch (err) {
    captureServiceError(err, "listAllCasesService");
    return { error: "An unexpected error occurred while listing cases", status: 500 };
  }
};

export const deleteReportService = async (
  env: Env,
  userId: string,
  caseId: string,
  reportId: string,
) => {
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

    const existingCase = await db.query.cases.findFirst({
      where: eq(casesSchema.id, caseId),
      columns: { id: true }
    });

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    await db.delete(caseReports).where(and(
      eq(caseReports.id, reportId),
      eq(caseReports.caseId, caseId)
    ));

    await db.insert(activityLogs).values({
      userId: userId,
      action: "deleted_report",
      entityType: "case",
      entityId: caseId,
      details: { report_id: reportId }
    });

    return { data: null };
  } catch (err) {
    captureServiceError(err, "deleteReportService");
    return { error: "An unexpected error occurred while deleting the report", status: 500 };
  }
};

export const createDocumentService = async (
  env: Env,
  userId: string,
  caseId: string,
  body: any,
) => {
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

    const existingCase = await db.query.cases.findFirst({
      where: eq(casesSchema.id, caseId),
      columns: { id: true }
    });

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    const { fileUrl, fileName, fileType, notes } = body;

    const [doc] = await db.insert(reportAttachments).values({
      caseId,
      fileUrl,
      fileName,
      contentType: fileType || "other",
      notes: notes || null
    }).returning({
      id: sql<string>`id`,
      case_id: sql<string>`case_id`,
      file_url: sql<string>`file_url`,
      file_name: sql<string>`file_name`,
      file_type: sql<string>`file_type`,
      notes: sql<string | null>`notes`,
      created_at: sql<Date>`created_at`
    });

    if (!doc) {
      return { error: "Failed to create document", status: 500 };
    }

    await db.insert(activityLogs).values({
      userId: userId,
      action: "added_document",
      entityType: "case",
      entityId: caseId,
      details: { file_name: fileName }
    });

    return { data: doc };
  } catch (err) {
    captureServiceError(err, "createDocumentService");
    return { error: "An unexpected error occurred while creating the document", status: 500 };
  }
};

export const deleteDocumentService = async (
  env: Env,
  userId: string,
  caseId: string,
  documentId: string,
) => {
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

    const existingCase = await db.query.cases.findFirst({
      where: eq(casesSchema.id, caseId)
    });

    if (!existingCase) {
      return { error: "Case not found", status: 404 };
    }

    await db.delete(reportAttachments).where(and(
      eq(reportAttachments.id, documentId),
      eq(reportAttachments.caseId, caseId)
    ));

    await db.insert(activityLogs).values({
      userId: userId,
      action: "deleted_document",
      entityType: "case",
      entityId: caseId,
      details: { document_id: documentId }
    });

    return { data: null };
  } catch (err) {
    captureServiceError(err, "deleteDocumentService");
    return { error: "An unexpected error occurred while deleting the document", status: 500 };
  }
};