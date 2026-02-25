-- ============================================================================
-- UltraCare Backend: V2 Complete Database Schema for Supabase
-- ============================================================================
-- This SQL file DROPS all existing V1 tables and recreates the schema
-- with all V2 changes including:
--   - Split patient address fields
--   - Pregnancy weeks/days replacing last_intercourse_date
--   - Human-readable case numbers
--   - Contact requests table
--   - Report templates table
--   - Referral doctor phone field
--   - Staff change_password_on_login
--   - Organization logo/registration
--   - Case visit payment tracking
-- ============================================================================

-- ============================================================================
-- DROP EXISTING SCHEMA (ORDER MATTERS - child tables first)
-- ============================================================================

-- Drop storage policies first
DROP POLICY IF EXISTS "Users can upload to own org folder" ON storage.objects;
DROP POLICY IF EXISTS "Users can read own org files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own org files" ON storage.objects;

-- Drop triggers
DROP TRIGGER IF EXISTS update_organizations_updated_at ON organizations;
DROP TRIGGER IF EXISTS update_organization_settings_updated_at ON organization_settings;
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
DROP TRIGGER IF EXISTS update_patients_updated_at ON patients;
DROP TRIGGER IF EXISTS update_referral_doctors_updated_at ON referral_doctors;
DROP TRIGGER IF EXISTS update_cases_updated_at ON cases;
DROP TRIGGER IF EXISTS update_case_reports_updated_at ON case_reports;

-- Drop function
DROP FUNCTION IF EXISTS update_updated_at_column();

-- Drop RLS policies
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN (
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- Drop tables (child → parent order)
DROP TABLE IF EXISTS report_documents CASCADE;
DROP TABLE IF EXISTS case_payments CASCADE;
DROP TABLE IF EXISTS case_reports CASCADE;
DROP TABLE IF EXISTS case_visits CASCADE;
DROP TABLE IF EXISTS cases CASCADE;
DROP TABLE IF EXISTS referral_doctors CASCADE;
DROP TABLE IF EXISTS patients CASCADE;
DROP TABLE IF EXISTS report_templates CASCADE;
DROP TABLE IF EXISTS contact_requests CASCADE;
DROP TABLE IF EXISTS profiles CASCADE;
DROP TABLE IF EXISTS organization_settings CASCADE;
DROP TABLE IF EXISTS organizations CASCADE;

-- Drop sequences
DROP SEQUENCE IF EXISTS case_number_seq;

-- ============================================================================
-- EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- SEQUENCES
-- ============================================================================
CREATE SEQUENCE case_number_seq START 1;

-- ============================================================================
-- ORGANIZATIONS TABLE
-- ============================================================================
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  email TEXT,
  logo_url TEXT,
  registration_number TEXT,
  website TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_organizations_name ON organizations(name);
COMMENT ON TABLE organizations IS 'Stores information about medical organizations/clinics';

-- ============================================================================
-- ORGANIZATION SETTINGS TABLE
-- ============================================================================
CREATE TABLE organization_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  sonography_price DECIMAL(10,2),
  obs_sonography_price DECIMAL(10,2),
  ct_price DECIMAL(10,2),
  mri_price DECIMAL(10,2),
  xray_price DECIMAL(10,2),
  default_price DECIMAL(10,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_org_settings UNIQUE (organization_id)
);

CREATE INDEX idx_org_settings_org ON organization_settings(organization_id);
COMMENT ON TABLE organization_settings IS 'Stores pricing and configuration for each organization';

-- ============================================================================
-- PROFILES TABLE (extends Supabase auth.users)
-- ============================================================================
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  email TEXT,
  username TEXT,
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  salary DECIMAL(10,2),
  role TEXT CHECK (role IN ('admin', 'doctor', 'staff', 'receptionist')) DEFAULT 'staff',
  change_password_on_login BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_profiles_org ON profiles(organization_id);
CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_profiles_email ON profiles(email);
CREATE INDEX idx_profiles_username ON profiles(username);

COMMENT ON TABLE profiles IS 'User profiles linked to Supabase auth, with role and organization';
COMMENT ON COLUMN profiles.role IS 'User role: admin, doctor, staff, or receptionist';
COMMENT ON COLUMN profiles.change_password_on_login IS 'If true, staff must change password on next login';

-- ============================================================================
-- PATIENTS TABLE
-- ============================================================================
CREATE TABLE patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sex TEXT CHECK (sex IN ('Male', 'Female', 'Other')) NOT NULL,
  date_of_birth TEXT,
  age_years INTEGER CHECK (age_years >= 0),
  age_months INTEGER CHECK (age_months >= 0 AND age_months <= 11),
  address_line_1 TEXT NOT NULL,
  address_line_2 TEXT,
  address_line_3 TEXT,
  area TEXT,
  city TEXT,
  pincode TEXT CHECK (pincode IS NULL OR pincode ~ '^[1-9][0-9]{5}$'),
  guardian_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  alternate_phone TEXT,
  -- Female-specific fields
  number_of_boys INTEGER CHECK (number_of_boys >= 0),
  number_of_girls INTEGER CHECK (number_of_girls >= 0),
  lmp DATE,
  pregnancy_weeks INTEGER CHECK (pregnancy_weeks >= 0),
  pregnancy_days INTEGER CHECK (pregnancy_days >= 0 AND pregnancy_days <= 6),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_patients_org ON patients(organization_id);
CREATE INDEX idx_patients_name ON patients(name);
CREATE INDEX idx_patients_phone ON patients(phone);
CREATE INDEX idx_patients_sex ON patients(sex);
CREATE INDEX idx_patients_created_at ON patients(created_at);

COMMENT ON TABLE patients IS 'Patient records with demographics and medical information';
COMMENT ON COLUMN patients.guardian_name IS 'Husband / Father / Guardian name';
COMMENT ON COLUMN patients.pregnancy_weeks IS 'Weeks of pregnancy (female patients only)';
COMMENT ON COLUMN patients.pregnancy_days IS 'Days of pregnancy, 0-6 (female patients only)';

-- ============================================================================
-- REFERRAL DOCTORS TABLE
-- ============================================================================
CREATE TABLE referral_doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  doctor_name TEXT NOT NULL,
  hospital_name TEXT NOT NULL,
  designation TEXT,
  phone TEXT,
  referral_percentage DECIMAL(5,2) NOT NULL CHECK (referral_percentage >= 0 AND referral_percentage <= 100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_referral_doctor UNIQUE (organization_id, doctor_name, hospital_name)
);

CREATE INDEX idx_referral_doctors_org ON referral_doctors(organization_id);
CREATE INDEX idx_referral_doctors_name ON referral_doctors(doctor_name);

COMMENT ON TABLE referral_doctors IS 'External doctors who refer patients to this organization';
COMMENT ON COLUMN referral_doctors.referral_percentage IS 'Commission percentage of case amount';

-- ============================================================================
-- CASES TABLE
-- ============================================================================
CREATE TABLE cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number TEXT NOT NULL,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  service_type TEXT CHECK (service_type IN ('Sonography', 'Obs. Sonography', 'C.T.', 'M.R.I.', 'X-Ray', 'N.A.')) NOT NULL,
  referred_by TEXT NOT NULL,
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  payment_mode TEXT CHECK (payment_mode IN ('cash', 'card', 'upi', 'other')) NOT NULL,
  attending_staff TEXT,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_cases_case_number ON cases(case_number);
CREATE INDEX idx_cases_org ON cases(organization_id);
CREATE INDEX idx_cases_patient ON cases(patient_id);
CREATE INDEX idx_cases_referred_by ON cases(referred_by);
CREATE INDEX idx_cases_created_at ON cases(created_at);
CREATE INDEX idx_cases_service_type ON cases(service_type);
CREATE INDEX idx_cases_org_date ON cases(organization_id, created_at);

COMMENT ON TABLE cases IS 'Medical cases/appointments for patients';
COMMENT ON COLUMN cases.case_number IS 'Human-readable case ID, e.g. UC-00001';
COMMENT ON COLUMN cases.is_deleted IS 'Soft delete flag (doctor only)';

-- ============================================================================
-- CASE VISITS TABLE
-- ============================================================================
CREATE TABLE case_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  visited_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT,
  amount DECIMAL(10,2) CHECK (amount >= 0),
  payment_mode TEXT CHECK (payment_mode IN ('cash', 'card', 'upi', 'other')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_case_visits_case ON case_visits(case_id);
CREATE INDEX idx_case_visits_visited_at ON case_visits(visited_at);

COMMENT ON TABLE case_visits IS 'Tracks patient visits for each case with optional payment';

-- ============================================================================
-- CASE REPORTS TABLE
-- ============================================================================
CREATE TABLE case_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  type TEXT CHECK (type IN ('Sonography', 'Obs. Sonography', 'X-Ray', 'C.T.', 'M.R.I.', 'other')) NOT NULL,
  content TEXT,
  image_url TEXT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_case_reports_case ON case_reports(case_id);
CREATE INDEX idx_case_reports_type ON case_reports(type);

COMMENT ON TABLE case_reports IS 'Medical reports associated with cases';

-- ============================================================================
-- REPORT DOCUMENTS TABLE
-- ============================================================================
CREATE TABLE report_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES case_reports(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT,
  file_size BIGINT,
  content_type TEXT,
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_report_documents_report ON report_documents(report_id);

COMMENT ON TABLE report_documents IS 'Files attached to case reports (DICOM, images, PDFs)';

-- ============================================================================
-- CASE PAYMENTS TABLE
-- ============================================================================
CREATE TABLE case_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  mode TEXT CHECK (mode IN ('cash', 'card', 'upi', 'other')) NOT NULL,
  paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_case_payments_case ON case_payments(case_id);
CREATE INDEX idx_case_payments_paid_at ON case_payments(paid_at);

COMMENT ON TABLE case_payments IS 'Tracks individual payments for cases';

-- ============================================================================
-- CONTACT REQUESTS TABLE
-- ============================================================================
CREATE TABLE contact_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'read', 'replied')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_contact_requests_status ON contact_requests(status);
CREATE INDEX idx_contact_requests_created_at ON contact_requests(created_at);

COMMENT ON TABLE contact_requests IS 'Stores contact form submissions from the public website';

-- ============================================================================
-- REPORT TEMPLATES TABLE
-- ============================================================================
CREATE TABLE report_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL CHECK (report_type IN ('Sonography', 'Obs. Sonography', 'X-Ray', 'C.T.', 'M.R.I.')),
  template_content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_org_report_template UNIQUE (organization_id, report_type)
);

CREATE INDEX idx_report_templates_org ON report_templates(organization_id);

COMMENT ON TABLE report_templates IS 'Customizable report templates per organization and report type';

-- ============================================================================
-- STORAGE BUCKET
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-images', 'report-images', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_requests ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Users can read own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Anyone can insert profile" ON profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Admins can read org profiles" ON profiles FOR SELECT
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));

-- ORGANIZATIONS
CREATE POLICY "Users can read own organization" ON organizations FOR SELECT
  USING (id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Anyone can insert organization" ON organizations FOR INSERT WITH CHECK (true);
CREATE POLICY "Admins can update organization" ON organizations FOR UPDATE
  USING (id IN (SELECT organization_id FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'doctor')));

-- ORGANIZATION SETTINGS
CREATE POLICY "Users can read org settings" ON organization_settings FOR SELECT
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Admins can manage org settings" ON organization_settings FOR ALL
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'doctor')));

-- PATIENTS
CREATE POLICY "Users can read org patients" ON patients FOR SELECT
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Users can insert patients" ON patients FOR INSERT
  WITH CHECK (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Users can update patients" ON patients FOR UPDATE
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));

-- REFERRAL DOCTORS
CREATE POLICY "Users can read org referral doctors" ON referral_doctors FOR SELECT
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Users can manage referral doctors" ON referral_doctors FOR ALL
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));

-- CASES
CREATE POLICY "Users can read org cases" ON cases FOR SELECT
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Users can insert cases" ON cases FOR INSERT
  WITH CHECK (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Users can update cases" ON cases FOR UPDATE
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Users can delete cases" ON cases FOR DELETE
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));

-- CASE VISITS
CREATE POLICY "Users can read org case visits" ON case_visits FOR SELECT
  USING (case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid())));
CREATE POLICY "Users can manage case visits" ON case_visits FOR ALL
  USING (case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid())));

-- CASE REPORTS
CREATE POLICY "Users can read org case reports" ON case_reports FOR SELECT
  USING (case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid())));
CREATE POLICY "Users can manage case reports" ON case_reports FOR ALL
  USING (case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid())));

-- REPORT DOCUMENTS
CREATE POLICY "Users can read org report documents" ON report_documents FOR SELECT
  USING (report_id IN (SELECT id FROM case_reports WHERE case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()))));
CREATE POLICY "Users can manage report documents" ON report_documents FOR ALL
  USING (report_id IN (SELECT id FROM case_reports WHERE case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()))));

-- CASE PAYMENTS
CREATE POLICY "Users can read org case payments" ON case_payments FOR SELECT
  USING (case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid())));
CREATE POLICY "Users can manage case payments" ON case_payments FOR ALL
  USING (case_id IN (SELECT id FROM cases WHERE organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid())));

-- REPORT TEMPLATES
CREATE POLICY "Users can read org report templates" ON report_templates FOR SELECT
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "Admins can manage report templates" ON report_templates FOR ALL
  USING (organization_id IN (SELECT organization_id FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'doctor')));

-- CONTACT REQUESTS (public insert, admin read)
CREATE POLICY "Anyone can insert contact request" ON contact_requests FOR INSERT WITH CHECK (true);
CREATE POLICY "Service role can read contact requests" ON contact_requests FOR SELECT USING (true);

-- STORAGE POLICIES
CREATE POLICY "Users can upload to own org folder" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'report-images' AND
    auth.role() = 'authenticated' AND
    (storage.foldername(name))[1] IN (SELECT organization_id::text FROM profiles WHERE id = auth.uid())
  );
CREATE POLICY "Users can read own org files" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'report-images' AND
    auth.role() = 'authenticated' AND
    (storage.foldername(name))[1] IN (SELECT organization_id::text FROM profiles WHERE id = auth.uid())
  );
CREATE POLICY "Users can delete own org files" ON storage.objects FOR DELETE
  USING (
    bucket_id = 'report-images' AND
    auth.role() = 'authenticated' AND
    (storage.foldername(name))[1] IN (SELECT organization_id::text FROM profiles WHERE id = auth.uid())
  );

-- ============================================================================
-- FUNCTIONS AND TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_organization_settings_updated_at BEFORE UPDATE ON organization_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_patients_updated_at BEFORE UPDATE ON patients FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_referral_doctors_updated_at BEFORE UPDATE ON referral_doctors FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cases_updated_at BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_case_reports_updated_at BEFORE UPDATE ON case_reports FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_report_templates_updated_at BEFORE UPDATE ON report_templates FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- DEFAULT REPORT TEMPLATES (will be copied for each new organization)
-- ============================================================================
-- These are inserted per-organization during org setup via the API.
-- Listed here as reference for the default templates.

-- Sonography Template:
-- ULTRASONOGRAPHY OF ABDOMEN (TA/TVS)
-- LIVER: is normal in size and parenchymal echotexture. No evidence of focal lesion. HBR and portal radicals are normal. Portal vein and CBD appears normal.
-- GALL BLADDER: is partially distended, under vision appears normal.
-- SPLEEN: appears normal in size and parenchymal echotexture. No evidence of focal lesion.
-- PANCREAS: under vision appears normal.
-- BOTH KIDNEYS: Rt kidney measures: __ x __ mm, Lt kidney measures: __ x __ mm. Cortical echotexture is normal. No evidence of calculi or hydronephrosis.
-- URINARY BLADDER: under vision appears normal.
-- UTERUS: is normal in size and echotexture. Endometrial thickness: __ mm.
-- BOTH OVARIES: appear normal.
-- NO FREE FLUID IN PERITONEAL CAVITY.
-- IMPRESSION:

-- ============================================================================
-- END OF MIGRATION V2
-- ============================================================================
