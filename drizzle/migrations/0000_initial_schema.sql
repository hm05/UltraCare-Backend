-- UltraCare Initial Schema Migration
-- Consolidated from migrations 0000, 0001, 0002

-- Organizations (root entity)
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text,
	"address" text,
	"phone" text,
	"email" text,
	"logo_url" text,
	"registration_number" text,
	"website" text,
	"form_f_image_url" text,
	"form_f_config" jsonb,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Users (authentication)
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text UNIQUE,
	"username" text,
	"password_hash" text,
	"role" text,
	"organization_id" uuid,
	"change_password_on_login" boolean,
	"email_verified" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Profiles (legacy - referenced by existing tables)
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text,
	"username" text,
	"first_name" text,
	"last_name" text,
	"phone" text,
	"role" text,
	"salary" numeric,
	"organization_id" uuid,
	"profile_picture_url" text,
	"change_password_on_login" boolean,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Refresh Tokens
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now()
);

-- Patients
CREATE TABLE "patients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text,
	"sex" text,
	"date_of_birth" timestamp,
	"age_years" integer,
	"age_months" integer,
	"address_line_1" text,
	"address_line_2" text,
	"address_line_3" text,
	"area" text,
	"city" text,
	"pincode" text,
	"guardian_name" text,
	"phone" text,
	"alternate_phone" text,
	"number_of_boys" integer,
	"number_of_girls" integer,
	"lmp" timestamp,
	"pregnancy_weeks" integer,
	"pregnancy_days" integer,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Referral Doctors
CREATE TABLE "referral_doctors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"doctor_name" text,
	"hospital_name" text,
	"designation" text,
	"phone" text,
	"referral_percentage" numeric,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Cases
CREATE TABLE "cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_number" text,
	"organization_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"service_type" text,
	"referred_by" text,
	"attending_staff" text,
	"amount" numeric,
	"payment_mode" text,
	"referral_doctor_id" uuid,
	"is_deleted" boolean DEFAULT false,
	"form_f_generated" boolean DEFAULT false,
	"form_f_generated_at" timestamp,
	"form_f_generated_by" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Case Reports
CREATE TABLE "case_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"type" text,
	"clinical_indication" text,
	"content" text,
	"impression" text,
	"description" text,
	"report_type" text,
	"status" text,
	"image_url" text,
	"last_edited_by" uuid,
	"last_edited_at" timestamp,
	"signed_at" timestamp,
	"signed_by" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

-- Case Payments
CREATE TABLE "case_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"amount" numeric,
	"mode" text,
	"paid_at" timestamp,
	"notes" text,
	"created_at" timestamp DEFAULT now()
);

-- Case Visits
CREATE TABLE "case_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"visited_at" timestamp,
	"notes" text,
	"amount" numeric,
	"payment_mode" text,
	"created_at" timestamp DEFAULT now()
);

-- Organization Settings
CREATE TABLE "organization_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"sonography_price" numeric,
	"obs_sonography_price" numeric,
	"ct_price" numeric,
	"mri_price" numeric,
	"xray_price" numeric,
	"default_price" numeric
);

-- Report Templates
CREATE TABLE "report_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"report_type" text,
	"template_content" text,
	"updated_at" timestamp DEFAULT now()
);

-- Report Documents
CREATE TABLE "report_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"report_id" uuid,
	"file_url" text,
	"file_name" text,
	"file_type" text,
	"file_size" integer,
	"content_type" text,
	"notes" text,
	"uploaded_at" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now()
);

-- Report Images
CREATE TABLE "report_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"image_url" text,
	"caption" text,
	"display_order" integer,
	"is_key_image" boolean,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now()
);

-- Activity Logs
CREATE TABLE "activity_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid,
	"action" text,
	"entity_type" text,
	"entity_id" uuid,
	"details" jsonb,
	"created_at" timestamp DEFAULT now()
);

-- Contact Requests
CREATE TABLE "contact_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text,
	"email" text,
	"subject" text,
	"message" text NOT NULL DEFAULT '',
	"status" text DEFAULT 'pending',
	"created_at" timestamp DEFAULT now()
);

-- Foreign Keys
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "cases" ADD CONSTRAINT "cases_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "cases" ADD CONSTRAINT "cases_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "cases" ADD CONSTRAINT "cases_referral_doctor_id_referral_doctors_id_fk" FOREIGN KEY ("referral_doctor_id") REFERENCES "public"."referral_doctors"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "cases" ADD CONSTRAINT "cases_form_f_generated_by_profiles_id_fk" FOREIGN KEY ("form_f_generated_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "case_payments" ADD CONSTRAINT "case_payments_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "case_reports" ADD CONSTRAINT "case_reports_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "case_reports" ADD CONSTRAINT "case_reports_last_edited_by_profiles_id_fk" FOREIGN KEY ("last_edited_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "case_reports" ADD CONSTRAINT "case_reports_signed_by_profiles_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "case_visits" ADD CONSTRAINT "case_visits_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "organization_settings" ADD CONSTRAINT "organization_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "patients" ADD CONSTRAINT "patients_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "referral_doctors" ADD CONSTRAINT "referral_doctors_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "report_documents" ADD CONSTRAINT "report_documents_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "report_documents" ADD CONSTRAINT "report_documents_report_id_case_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."case_reports"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_report_id_case_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."case_reports"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "report_templates" ADD CONSTRAINT "report_templates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
