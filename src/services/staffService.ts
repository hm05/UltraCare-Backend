import { captureServiceError } from "../utils/sentry";
import { getDrizzle } from "../db/drizzle";
import type { Env } from "../env";
import { users, staff, staffAttendance, cases as casesSchema } from "../db/schema";
import { eq, and, sql, desc, inArray } from "drizzle-orm";
import { createOrgRepository } from "../db/repository";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const createStaffService = async (
  env: Env,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const callerProfile = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId || callerProfile.role !== "doctor") {
      return { error: "Forbidden", status: 403 };
    }

    const { firstName, lastName, phone, birthday, salary } = body;

    if (!firstName || !lastName) {
      return { error: "First and Last name are required", status: 400 };
    }

    const [newStaff] = await baseDb.insert(staff).values({
      organizationId: callerProfile.organizationId,
      firstName,
      lastName,
      phone: phone || null,
      birthday: birthday || null,
      salary: salary ? String(salary) : null,
    }).returning();

    return { data: { message: "Staff created successfully", staff: newStaff } };
  } catch (err) {
    captureServiceError(err, "createStaffService");
    return { error: "An unexpected error occurred", status: 500 };
  }
};

export const updateStaffService = async (
  env: Env,
  userId: string,
  staffId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const callerProfile = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId || callerProfile.role !== "doctor") {
      return { error: "Forbidden", status: 403 };
    }

    const updates: any = {};
    if (body.firstName !== undefined) updates.firstName = body.firstName;
    if (body.lastName !== undefined) updates.lastName = body.lastName;
    if (body.phone !== undefined) updates.phone = body.phone || null;
    if (body.birthday !== undefined) updates.birthday = body.birthday || null;
    if (body.salary !== undefined) updates.salary = body.salary ? String(body.salary) : null;

    if (Object.keys(updates).length === 0) return { error: "No updates provided", status: 400 };

    const [updatedStaff] = await baseDb.update(staff)
      .set(updates)
      .where(and(eq(staff.id, staffId), eq(staff.organizationId, callerProfile.organizationId)))
      .returning();

    if (!updatedStaff) return { error: "Staff not found", status: 404 };

    return { data: { message: "Staff updated successfully", staff: updatedStaff } };
  } catch (err) {
    captureServiceError(err, "updateStaffService");
    return { error: "An unexpected error occurred", status: 500 };
  }
};

export const deleteStaffService = async (
  env: Env,
  userId: string,
  staffId: string,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const callerProfile = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId || callerProfile.role !== "doctor") {
      return { error: "Forbidden", status: 403 };
    }

    await baseDb.delete(staff)
      .where(and(eq(staff.id, staffId), eq(staff.organizationId, callerProfile.organizationId)));

    return { data: { message: "Staff deleted successfully" } };
  } catch (err) {
    captureServiceError(err, "deleteStaffService");
    return { error: "An unexpected error occurred", status: 500 };
  }
};

export const getStaffListService = async (
  env: Env,
  userId: string,
  month?: number,
  year?: number,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const callerProfile = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId) {
      return { error: "Forbidden", status: 403 };
    }

    const staffList = await baseDb.query.staff.findMany({
      where: eq(staff.organizationId, callerProfile.organizationId),
      with: {
        attendance: true,
        cases: true
      },
      orderBy: [desc(staff.createdAt)]
    });

    const targetMonth = month !== undefined ? month : new Date().getMonth();
    const targetYear = year !== undefined ? year : new Date().getFullYear();
    const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();

    const mapped = staffList.map(s => {
      const monthAttendance = s.attendance.filter(a => {
        const d = new Date(a.date);
        return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
      });

      const absencesCount = monthAttendance.filter(a => a.status === 'absent').length;
      const baseSalary = parseFloat(s.salary || "0");
      
      const salaryDeduction = (baseSalary / daysInMonth) * absencesCount;
      const calculatedSalary = Math.max(0, baseSalary - salaryDeduction);

      return {
        id: s.id,
        first_name: s.firstName,
        last_name: s.lastName,
        name: `${s.firstName} ${s.lastName}`.trim(),
        phone: s.phone,
        base_salary: baseSalary,
        calculated_salary: Math.round(calculatedSalary),
        absences_this_month: absencesCount,
        total_cases_attended: s.cases.length,
        created_at: s.createdAt
      };
    });

    return { data: { staff: mapped } };
  } catch (err) {
    captureServiceError(err, "getStaffListService");
    return { error: "An unexpected error occurred", status: 500 };
  }
};



export const markStaffAbsentService = async (
  env: Env,
  userId: string,
  staffId: string,
  dateStr: string
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const callerProfile = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId || callerProfile.role !== "doctor") {
      return { error: "Forbidden", status: 403 };
    }

    const s = await baseDb.query.staff.findFirst({
      where: and(eq(staff.id, staffId), eq(staff.organizationId, callerProfile.organizationId)),
    });

    if (!s) return { error: "Staff not found", status: 404 };

    const targetDate = new Date(dateStr);
    
    // Check if already marked absent
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const existing = await baseDb.query.staffAttendance.findFirst({
      where: and(
        eq(staffAttendance.staffId, staffId),
        sql`${staffAttendance.date} >= ${startOfDay.toISOString()}`,
        sql`${staffAttendance.date} <= ${endOfDay.toISOString()}`
      )
    });

    if (existing) {
      // Toggle absence (delete it if it exists)
      await baseDb.delete(staffAttendance).where(eq(staffAttendance.id, existing.id));
      return { data: { message: "Absence removed", marked_absent: false } };
    } else {
      await baseDb.insert(staffAttendance).values({
        staffId,
        date: targetDate,
        status: "absent"
      });
      return { data: { message: "Marked absent", marked_absent: true } };
    }

  } catch (err) {
    captureServiceError(err, "markStaffAbsentService");
    return { error: "An unexpected error occurred", status: 500 };
  }
};

export const getStaffDetailService = async (
  env: Env,
  userId: string,
  staffId: string,
): Promise<ServiceResult<any>> => {
  try {
    const baseDb = getDrizzle(env);
    const callerProfile = await baseDb.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { organizationId: true, role: true }
    });

    if (!callerProfile?.organizationId) {
      return { error: "Forbidden", status: 403 };
    }

    const staffRecord = await baseDb.query.staff.findFirst({
      where: and(
        eq(staff.id, staffId),
        eq(staff.organizationId, callerProfile.organizationId)
      ),
      with: {
        attendance: true,
        cases: {
          orderBy: [desc(casesSchema.createdAt)],
          with: {
            patient: { columns: { id: true, name: true } }
          }
        }
      }
    });

    if (!staffRecord) {
      return { error: "Staff not found", status: 404 };
    }

    // Build events list
    const events: any[] = [];

    // Joining date event
    events.push({
      type: 'joined',
      title: 'Joined',
      date: staffRecord.createdAt,
      description: `${staffRecord.firstName} ${staffRecord.lastName} joined the organization`
    });

    // Birthday event (if set)
    if (staffRecord.birthday) {
      events.push({
        type: 'birthday',
        title: 'Birthday',
        date: staffRecord.birthday,
        description: `${staffRecord.firstName} ${staffRecord.lastName}'s birthday`
      });
    }

    // Absence events
    staffRecord.attendance?.forEach((a: any) => {
      events.push({
        type: 'absent',
        title: 'Absent',
        date: a.date,
        description: 'Marked absent'
      });
    });

    // Sort events by date (descending)
    events.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return {
      data: {
        id: staffRecord.id,
        first_name: staffRecord.firstName,
        last_name: staffRecord.lastName,
        phone: staffRecord.phone,
        birthday: staffRecord.birthday,
        salary: staffRecord.salary,
        created_at: staffRecord.createdAt,
        absences: staffRecord.attendance?.length ?? 0,
        events,
        cases: (staffRecord.cases ?? []).map((c: any) => ({
          id: c.id,
          case_number: c.caseNumber,
          service_type: c.serviceType,
          amount: c.amount,
          payment_mode: c.paymentMode,
          created_at: c.createdAt,
          patient_name: c.patient?.name ?? null,
        }))
      }
    };
  } catch (err) {
    captureServiceError(err, "getStaffDetailService");
    return { error: "An unexpected error occurred", status: 500 };
  }
};
