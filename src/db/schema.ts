import { pgTable, uuid, text, boolean, timestamp, numeric, integer, jsonb, date } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ─────────────────────────────────────────────────────────────────────────────
// Tables
// ─────────────────────────────────────────────────────────────────────────────

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name"),
  address: text("address"),
  email: text("email"),
  logoUrl: text("logo_url"),
  registrationNumber: text("registration_number"),
  website: text("website"),
  formFImageUrl: text("form_f_image_url"),
  formFConfig: jsonb("form_f_config"),
  phone: text("phone"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const doctors = pgTable("doctors", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone"),
  profilePictureUrl: text("profile_picture_url"),
  specialization: text("specialization"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const staff = pgTable("staff", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone"),
  birthday: date("birthday"),
  salary: numeric("salary"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const staffAttendance = pgTable("staff_attendance", {
  id: uuid("id").defaultRandom().primaryKey(),
  staffId: uuid("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
  date: timestamp("date").notNull(),
  status: text("status").notNull(), // e.g. 'absent'
  createdAt: timestamp("created_at").defaultNow(),
});

export const organizationSettings = pgTable("organization_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  servicesPricing: jsonb("services_pricing"),
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  emailVerified: boolean("email_verified").default(false),
  username: text("username"),
  role: text("role"),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  changePasswordOnLogin: boolean("change_password_on_login"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const patients = pgTable("patients", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name"),
  sex: text("sex"),
  dateOfBirth: timestamp("date_of_birth"),
  ageYears: integer("age_years"),
  ageMonths: integer("age_months"),
  addressLine1: text("address_line_1"),
  addressLine2: text("address_line_2"),
  addressLine3: text("address_line_3"),
  area: text("area"),
  city: text("city"),
  pincode: text("pincode"),
  guardianName: text("guardian_name"),
  phone: text("phone"),
  alternatePhone: text("alternate_phone"),
  medicalHistory: jsonb("medical_history"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const cases = pgTable("cases", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseNumber: text("case_number"),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  serviceType: text("service_type"),
  referredBy: text("referred_by"),
  attendingStaffId: uuid("attending_staff_id").references(() => staff.id, { onDelete: "set null" }),
  amount: numeric("amount"),
  paymentMode: text("payment_mode"),
  referralDoctorId: uuid("referral_doctor_id").references(() => referralDoctors.id, { onDelete: "set null" }),
  isDeleted: boolean("is_deleted").default(false),
  formFGenerated: boolean("form_f_generated").default(false),
  formFGeneratedAt: timestamp("form_f_generated_at"),
  formFGeneratedBy: uuid("form_f_generated_by").references(() => users.id, { onDelete: "set null" }),
  createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const caseReports = pgTable("case_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  type: text("type"),
  clinicalIndication: text("clinical_indication"),
  content: text("content"),
  impression: text("impression"),
  description: text("description"),
  reportType: text("report_type"),
  status: text("status"),
  imageUrl: text("image_url"),
  lastEditedBy: uuid("last_edited_by").references(() => users.id, { onDelete: "set null" }),
  lastEditedAt: timestamp("last_edited_at"),
  signedAt: timestamp("signed_at"),
  signedBy: uuid("signed_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const reportAttachments = pgTable("report_attachments", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  reportId: uuid("report_id").references(() => caseReports.id, { onDelete: "cascade" }),
  attachmentType: text("attachment_type"),
  fileUrl: text("file_url"),
  fileName: text("file_name"),
  fileType: text("file_type"),
  fileSize: integer("file_size"),
  contentType: text("content_type"),
  caption: text("caption"),
  displayOrder: integer("display_order"),
  isKeyImage: boolean("is_key_image"),
  notes: text("notes"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const reportTemplates = pgTable("report_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  reportType: text("report_type"),
  templateContent: text("template_content"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const referralDoctors = pgTable("referral_doctors", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  doctorName: text("doctor_name"),
  hospitalName: text("hospital_name"),
  designation: text("designation"),
  referralPercentage: numeric("referral_percentage"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const activityLogs = pgTable("activity_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action"),
  entityType: text("entity_type"),
  entityId: uuid("entity_id"),
  details: jsonb("details"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const visits = pgTable("visits", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  visitDate: timestamp("visit_date").notNull(),
  reason: text("reason"),
  attendingStaffId: uuid("attending_staff_id").references(() => staff.id, { onDelete: "set null" }),
  clinicalNotes: text("clinical_notes"),
  amount: numeric("amount"),
  paymentMode: text("payment_mode"),
  createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const contactRequests = pgTable("contact_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name"),
  email: text("email"),
  subject: text("subject"),
  message: text("message").notNull(),
  status: text("status").default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Relations
// ─────────────────────────────────────────────────────────────────────────────

export const usersRelations = relations(users, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [users.organizationId],
    references: [organizations.id],
  }),
  refreshTokens: many(refreshTokens),
  doctor: one(doctors),
  casesCreated: many(cases, { relationName: "caseCreator" }),
}));


export const doctorsRelations = relations(doctors, ({ one }) => ({
  user: one(users, {
    fields: [doctors.userId],
    references: [users.id],
  }),
  organization: one(organizations, {
    fields: [doctors.organizationId],
    references: [organizations.id],
  }),
}));

export const staffRelations = relations(staff, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [staff.organizationId],
    references: [organizations.id],
  }),
  attendance: many(staffAttendance),
  cases: many(cases, { relationName: "attendingStaff" }),
}));

export const staffAttendanceRelations = relations(staffAttendance, ({ one }) => ({
  staff: one(staff, {
    fields: [staffAttendance.staffId],
    references: [staff.id],
  }),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [patients.organizationId],
    references: [organizations.id],
  }),
  cases: many(cases),
}));

export const casesRelations = relations(cases, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [cases.organizationId],
    references: [organizations.id],
  }),
  patient: one(patients, {
    fields: [cases.patientId],
    references: [patients.id],
  }),
  attendingStaff: one(staff, {
    fields: [cases.attendingStaffId],
    references: [staff.id],
    relationName: "attendingStaff",
  }),
  createdByUser: one(users, {
    fields: [cases.createdByUserId],
    references: [users.id],
    relationName: "caseCreator",
  }),
  reports: many(caseReports),
  attachments: many(reportAttachments),
  visits: many(visits),
}));

export const caseReportsRelations = relations(caseReports, ({ one, many }) => ({
  case: one(cases, {
    fields: [caseReports.caseId],
    references: [cases.id],
  }),
  attachments: many(reportAttachments),
}));

export const reportAttachmentsRelations = relations(reportAttachments, ({ one }) => ({
  case: one(cases, {
    fields: [reportAttachments.caseId],
    references: [cases.id],
  }),
  report: one(caseReports, {
    fields: [reportAttachments.reportId],
    references: [caseReports.id],
  }),
  creator: one(users, {
    fields: [reportAttachments.createdBy],
    references: [users.id],
  }),
}));

export const organizationSettingsRelations = relations(organizationSettings, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationSettings.organizationId],
    references: [organizations.id],
  }),
}));

export const reportTemplatesRelations = relations(reportTemplates, ({ one }) => ({
  organization: one(organizations, {
    fields: [reportTemplates.organizationId],
    references: [organizations.id],
  }),
}));

export const referralDoctorsRelations = relations(referralDoctors, ({ one }) => ({
  organization: one(organizations, {
    fields: [referralDoctors.organizationId],
    references: [organizations.id],
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [activityLogs.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [activityLogs.userId],
    references: [users.id],
  }),
}));

export const visitsRelations = relations(visits, ({ one }) => ({
  case: one(cases, {
    fields: [visits.caseId],
    references: [cases.id],
  }),
  organization: one(organizations, {
    fields: [visits.organizationId],
    references: [organizations.id],
  }),
  attendingStaff: one(staff, {
    fields: [visits.attendingStaffId],
    references: [staff.id],
  }),
  createdBy: one(users, {
    fields: [visits.createdByUserId],
    references: [users.id],
  }),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, {
    fields: [refreshTokens.userId],
    references: [users.id],
  }),
}));

// Export DrizzleClient convenience type
export type { DrizzleDatabase as DrizzleClient } from "./drizzle";
