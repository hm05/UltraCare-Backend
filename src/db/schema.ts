import { pgTable, uuid, text, boolean, timestamp, numeric, integer, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ─────────────────────────────────────────────────────────────────────────────
// Tables
// ─────────────────────────────────────────────────────────────────────────────

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  logoUrl: text("logo_url"),
  registrationNumber: text("registration_number"),
  website: text("website"),
  formFImageUrl: text("form_f_image_url"),
  formFConfig: jsonb("form_f_config"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const organizationSettings = pgTable("organization_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  sonographyPrice: numeric("sonography_price"),
  obsSonographyPrice: numeric("obs_sonography_price"),
  ctPrice: numeric("ct_price"),
  mriPrice: numeric("mri_price"),
  xrayPrice: numeric("xray_price"),
  defaultPrice: numeric("default_price"),
});

export const profiles = pgTable("profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email"),
  username: text("username"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone"),
  role: text("role"),
  salary: numeric("salary"),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  profilePictureUrl: text("profile_picture_url"),
  changePasswordOnLogin: boolean("change_password_on_login"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const patients = pgTable("patients", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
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
  numberOfBoys: integer("number_of_boys"),
  numberOfGirls: integer("number_of_girls"),
  lmp: timestamp("lmp"),
  pregnancyWeeks: integer("pregnancy_weeks"),
  pregnancyDays: integer("pregnancy_days"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const cases = pgTable("cases", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseNumber: text("case_number"),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  serviceType: text("service_type"),
  referredBy: text("referred_by"),
  attendingStaff: text("attending_staff"),
  amount: numeric("amount"),
  paymentMode: text("payment_mode"),
  referralDoctorId: uuid("referral_doctor_id").references(() => referralDoctors.id, { onDelete: "set null" }),
  isDeleted: boolean("is_deleted").default(false),
  formFGenerated: boolean("form_f_generated").default(false),
  formFGeneratedAt: timestamp("form_f_generated_at"),
  formFGeneratedBy: uuid("form_f_generated_by").references(() => profiles.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const caseVisits = pgTable("case_visits", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  visitedAt: timestamp("visited_at"),
  notes: text("notes"),
  amount: numeric("amount"),
  paymentMode: text("payment_mode"),
  createdAt: timestamp("created_at").defaultNow(),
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
  lastEditedBy: uuid("last_edited_by").references(() => profiles.id, { onDelete: "set null" }),
  lastEditedAt: timestamp("last_edited_at"),
  signedAt: timestamp("signed_at"),
  signedBy: uuid("signed_by").references(() => profiles.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const casePayments = pgTable("case_payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  amount: numeric("amount"),
  mode: text("mode"),
  paidAt: timestamp("paid_at"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const reportDocuments = pgTable("report_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  reportId: uuid("report_id").references(() => caseReports.id, { onDelete: "cascade" }),
  fileUrl: text("file_url"),
  fileName: text("file_name"),
  fileType: text("file_type"),
  fileSize: integer("file_size"),
  contentType: text("content_type"),
  notes: text("notes"),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const reportImages = pgTable("report_images", {
  id: uuid("id").defaultRandom().primaryKey(),
  reportId: uuid("report_id").notNull().references(() => caseReports.id, { onDelete: "cascade" }),
  imageUrl: text("image_url"),
  caption: text("caption"),
  displayOrder: integer("display_order"),
  isKeyImage: boolean("is_key_image"),
  createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const reportTemplates = pgTable("report_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  reportType: text("report_type"),
  templateContent: text("template_content"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const referralDoctors = pgTable("referral_doctors", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  doctorName: text("doctor_name"),
  hospitalName: text("hospital_name"),
  designation: text("designation"),
  phone: text("phone"),
  referralPercentage: numeric("referral_percentage"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const activityLogs = pgTable("activity_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => profiles.id, { onDelete: "set null" }),
  action: text("action"),
  entityType: text("entity_type"),
  entityId: uuid("entity_id"),
  details: jsonb("details"),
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

export const profilesRelations = relations(profiles, ({ one }) => ({
  organization: one(organizations, {
    fields: [profiles.organizationId],
    references: [organizations.id],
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
  visits: many(caseVisits),
  reports: many(caseReports),
  payments: many(casePayments),
  documents: many(reportDocuments),
}));

export const caseVisitsRelations = relations(caseVisits, ({ one }) => ({
  case: one(cases, {
    fields: [caseVisits.caseId],
    references: [cases.id],
  }),
}));

export const caseReportsRelations = relations(caseReports, ({ one, many }) => ({
  case: one(cases, {
    fields: [caseReports.caseId],
    references: [cases.id],
  }),
  images: many(reportImages),
}));

export const casePaymentsRelations = relations(casePayments, ({ one }) => ({
  case: one(cases, {
    fields: [casePayments.caseId],
    references: [cases.id],
  }),
}));

export const reportDocumentsRelations = relations(reportDocuments, ({ one }) => ({
  case: one(cases, {
    fields: [reportDocuments.caseId],
    references: [cases.id],
  }),
}));

export const reportImagesRelations = relations(reportImages, ({ one }) => ({
  report: one(caseReports, {
    fields: [reportImages.reportId],
    references: [caseReports.id],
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
  profile: one(profiles, {
    fields: [activityLogs.userId],
    references: [profiles.id],
  }),
}));

// Export DrizzleClient convenience type
export type { DrizzleDatabase as DrizzleClient } from "./drizzle";
