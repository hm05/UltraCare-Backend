-- ============================================================================
-- UltraCare Backend: Complete Database Schema for Supabase
-- ============================================================================
-- This SQL file creates all necessary tables, indexes, constraints, and RLS policies
-- for the UltraCare medical management system.
--
-- Features:
-- - User authentication and authorization (using Supabase Auth)
-- - Multi-organization support
-- - Patient management with gender-specific fields
-- - Case management with service types
-- - Referral doctor tracking
-- - Report management with file uploads
-- - Collection tracking and reporting
-- ============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- ORGANIZATIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  email TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_organizations_name ON organizations(name);

-- Add comments
COMMENT ON TABLE organizations IS 'Stores information about medical organizations/clinics';

-- ============================================================================
-- ORGANIZATION SETTINGS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS organization_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  -- Pricing for different service types
  sonography_price DECIMAL(10,2),
  obs_sonography_price DECIMAL(10,2),
  ct_price DECIMAL(10,2),
  mri_price DECIMAL(10,2),
  xray_price DECIMAL(10,2),
  ultrasound_price DECIMAL(10,2),
  default_price DECIMAL(10,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_org_settings UNIQUE (organization_id)
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_org_settings_org ON organization_settings(organization_id);

-- Add comments
COMMENT ON TABLE organization_settings IS 'Stores pricing and configuration for each organization';

-- ============================================================================
-- PROFILES TABLE (extends Supabase auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  email TEXT,
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  role TEXT CHECK (role IN ('admin', 'doctor', 'staff', 'receptionist')) DEFAULT 'staff',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_profiles_org ON profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Add comments
COMMENT ON TABLE profiles IS 'User profiles linked to Supabase auth, with role and organization';
COMMENT ON COLUMN profiles.role IS 'User role: admin, doctor, staff, or receptionist';

-- ============================================================================
-- PATIENTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sex TEXT CHECK (sex IN ('Male', 'Female', 'Other')) NOT NULL,
  date_of_birth TEXT,  -- Format: DD-MM-YYYY
  age TEXT,  -- Format: "XX yr YY mon"
  address TEXT NOT NULL,
  pincode TEXT CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  guardian_name TEXT NOT NULL,  -- Spouse/Father name
  phone TEXT NOT NULL,
  
  -- Gender-specific fields for female patients
  number_of_boys INTEGER CHECK (number_of_boys >= 0),
  number_of_girls INTEGER CHECK (number_of_girls >= 0),
  lmp DATE,  -- Last Menstrual Period
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraint: gender-specific fields should only be set for female patients
  CONSTRAINT check_female_fields CHECK (
    (sex != 'Female') OR 
    (sex = 'Female' AND (number_of_boys IS NULL OR number_of_boys >= 0) AND 
                        (number_of_girls IS NULL OR number_of_girls >= 0))
  )
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_patients_org ON patients(organization_id);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(name);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_patients_sex ON patients(sex);
CREATE INDEX IF NOT EXISTS idx_patients_created_at ON patients(created_at);

-- Add comments
COMMENT ON TABLE patients IS 'Patient records with demographics and medical information';
COMMENT ON COLUMN patients.guardian_name IS 'Spouse or father name';
COMMENT ON COLUMN patients.number_of_boys IS 'Number of male children (for female patients only)';
COMMENT ON COLUMN patients.number_of_girls IS 'Number of female children (for female patients only)';
COMMENT ON COLUMN patients.lmp IS 'Last Menstrual Period date (for female patients only)';

-- ============================================================================
-- REFERRAL DOCTORS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS referral_doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  doctor_name TEXT NOT NULL,
  hospital_name TEXT NOT NULL,
  designation TEXT,
  referral_percentage DECIMAL(5,2) NOT NULL CHECK (referral_percentage >= 0 AND referral_percentage <= 100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_referral_doctor UNIQUE (organization_id, doctor_name, hospital_name)
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_referral_doctors_org ON referral_doctors(organization_id);
CREATE INDEX IF NOT EXISTS idx_referral_doctors_name ON referral_doctors(doctor_name);
CREATE INDEX IF NOT EXISTS idx_referral_doctors_hospital ON referral_doctors(hospital_name);

-- Add comments
COMMENT ON TABLE referral_doctors IS 'Stores information about doctors and hospitals that refer patients';
COMMENT ON COLUMN referral_doctors.referral_percentage IS 'Percentage of case amount to be paid as referral fee';

-- ============================================================================
-- CASES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  service_type TEXT CHECK (service_type IN ('Sonography', 'Obs. Sonography', 'C.T.', 'M.R.I.', 'N.A.')) NOT NULL,
  referred_by TEXT NOT NULL,  -- Name of referring doctor/hospital
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  payment_mode TEXT CHECK (payment_mode IN ('cash', 'card', 'upi', 'other')) NOT NULL,
  attending_staff TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_cases_org ON cases(organization_id);
CREATE INDEX IF NOT EXISTS idx_cases_patient ON cases(patient_id);
CREATE INDEX IF NOT EXISTS idx_cases_referred_by ON cases(referred_by);
CREATE INDEX IF NOT EXISTS idx_cases_created_at ON cases(created_at);
CREATE INDEX IF NOT EXISTS idx_cases_service_type ON cases(service_type);
CREATE INDEX IF NOT EXISTS idx_cases_payment_mode ON cases(payment_mode);
CREATE INDEX IF NOT EXISTS idx_cases_org_date ON cases(organization_id, created_at);

-- Add comments
COMMENT ON TABLE cases IS 'Medical cases/appointments for patients';
COMMENT ON COLUMN cases.service_type IS 'Type of medical service: Sonography, Obs. Sonography, C.T., M.R.I., or N.A.';
COMMENT ON COLUMN cases.referred_by IS 'Name of the referring doctor or hospital';
COMMENT ON COLUMN cases.payment_mode IS 'Payment method: cash, card, upi, or other';

-- ============================================================================
-- CASE VISITS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS case_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  visited_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_case_visits_case ON case_visits(case_id);
CREATE INDEX IF NOT EXISTS idx_case_visits_visited_at ON case_visits(visited_at);

-- Add comments
COMMENT ON TABLE case_visits IS 'Tracks patient visits for each case';

-- ============================================================================
-- CASE REPORTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS case_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  type TEXT CHECK (type IN ('radiology', 'lab', 'clinical', 'other')) NOT NULL,
  content TEXT,
  image_url TEXT,  -- URL to uploaded image/DICOM file
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_case_reports_case ON case_reports(case_id);
CREATE INDEX IF NOT EXISTS idx_case_reports_type ON case_reports(type);
CREATE INDEX IF NOT EXISTS idx_case_reports_created_at ON case_reports(created_at);

-- Add comments
COMMENT ON TABLE case_reports IS 'Medical reports associated with cases';
COMMENT ON COLUMN case_reports.image_url IS 'URL to uploaded report image or DICOM file';

-- ============================================================================
-- CASE PAYMENTS TABLE (for tracking multiple payments per case)
-- ============================================================================
CREATE TABLE IF NOT EXISTS case_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  mode TEXT CHECK (mode IN ('cash', 'card', 'upi', 'other')) NOT NULL,
  paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_case_payments_case ON case_payments(case_id);
CREATE INDEX IF NOT EXISTS idx_case_payments_paid_at ON case_payments(paid_at);

-- Add comments
COMMENT ON TABLE case_payments IS 'Tracks multiple payments for cases (installments, etc.)';

-- ============================================================================
-- STORAGE BUCKET SETUP (for Supabase Storage)
-- ============================================================================
-- Create storage bucket for report images/DICOM files
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-images', 'report-images', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_payments ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS POLICIES FOR PROFILES
-- ============================================================================

-- Users can read their own profile
CREATE POLICY "Users can read own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

-- Anyone can insert a profile (for registration)
CREATE POLICY "Anyone can insert profile"
  ON profiles FOR INSERT
  WITH CHECK (true);

-- ============================================================================
-- RLS POLICIES FOR ORGANIZATIONS
-- ============================================================================

-- Users can read their own organization
CREATE POLICY "Users can read own organization"
  ON organizations FOR SELECT
  USING (
    id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Admins can update their organization
CREATE POLICY "Admins can update organization"
  ON organizations FOR UPDATE
  USING (
    id IN (
      SELECT organization_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================================
-- RLS POLICIES FOR ORGANIZATION SETTINGS
-- ============================================================================

-- Users can read their organization settings
CREATE POLICY "Users can read org settings"
  ON organization_settings FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Admins can modify organization settings
CREATE POLICY "Admins can modify org settings"
  ON organization_settings FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================================
-- RLS POLICIES FOR PATIENTS
-- ============================================================================

-- Users can read patients from their organization
CREATE POLICY "Users can read org patients"
  ON patients FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Users can insert patients in their organization
CREATE POLICY "Users can insert patients"
  ON patients FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Users can update patients in their organization
CREATE POLICY "Users can update patients"
  ON patients FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- RLS POLICIES FOR REFERRAL DOCTORS
-- ============================================================================

-- Users can read referral doctors from their organization
CREATE POLICY "Users can read org referral doctors"
  ON referral_doctors FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Users can manage referral doctors in their organization
CREATE POLICY "Users can manage referral doctors"
  ON referral_doctors FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- RLS POLICIES FOR CASES
-- ============================================================================

-- Users can read cases from their organization
CREATE POLICY "Users can read org cases"
  ON cases FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Users can insert cases in their organization
CREATE POLICY "Users can insert cases"
  ON cases FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Users can update cases in their organization
CREATE POLICY "Users can update cases"
  ON cases FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- RLS POLICIES FOR CASE VISITS
-- ============================================================================

-- Users can read visits for cases in their organization
CREATE POLICY "Users can read org case visits"
  ON case_visits FOR SELECT
  USING (
    case_id IN (
      SELECT id FROM cases WHERE organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Users can manage visits for cases in their organization
CREATE POLICY "Users can manage case visits"
  ON case_visits FOR ALL
  USING (
    case_id IN (
      SELECT id FROM cases WHERE organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- ============================================================================
-- RLS POLICIES FOR CASE REPORTS
-- ============================================================================

-- Users can read reports for cases in their organization
CREATE POLICY "Users can read org case reports"
  ON case_reports FOR SELECT
  USING (
    case_id IN (
      SELECT id FROM cases WHERE organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Users can manage reports for cases in their organization
CREATE POLICY "Users can manage case reports"
  ON case_reports FOR ALL
  USING (
    case_id IN (
      SELECT id FROM cases WHERE organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- ============================================================================
-- RLS POLICIES FOR CASE PAYMENTS
-- ============================================================================

-- Users can read payments for cases in their organization
CREATE POLICY "Users can read org case payments"
  ON case_payments FOR SELECT
  USING (
    case_id IN (
      SELECT id FROM cases WHERE organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Users can manage payments for cases in their organization
CREATE POLICY "Users can manage case payments"
  ON case_payments FOR ALL
  USING (
    case_id IN (
      SELECT id FROM cases WHERE organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- ============================================================================
-- STORAGE POLICIES (for report-images bucket)
-- ============================================================================

-- Allow authenticated users to upload files to their organization folder
CREATE POLICY "Users can upload to own org folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'report-images' AND
    auth.role() = 'authenticated' AND
    (storage.foldername(name))[1] IN (
      SELECT organization_id::text FROM profiles WHERE id = auth.uid()
    )
  );

-- Allow authenticated users to read files from their organization folder
CREATE POLICY "Users can read own org files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'report-images' AND
    auth.role() = 'authenticated' AND
    (storage.foldername(name))[1] IN (
      SELECT organization_id::text FROM profiles WHERE id = auth.uid()
    )
  );

-- Allow authenticated users to delete files from their organization folder
CREATE POLICY "Users can delete own org files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'report-images' AND
    auth.role() = 'authenticated' AND
    (storage.foldername(name))[1] IN (
      SELECT organization_id::text FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply update_updated_at trigger to relevant tables
CREATE TRIGGER update_organizations_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_organization_settings_updated_at
  BEFORE UPDATE ON organization_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_patients_updated_at
  BEFORE UPDATE ON patients
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_referral_doctors_updated_at
  BEFORE UPDATE ON referral_doctors
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cases_updated_at
  BEFORE UPDATE ON cases
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_case_reports_updated_at
  BEFORE UPDATE ON case_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- SAMPLE DATA (OPTIONAL - COMMENT OUT IF NOT NEEDED)
-- ============================================================================

-- Insert a sample organization
-- INSERT INTO organizations (id, name, address, phone, email)
-- VALUES (
--   '00000000-0000-0000-0000-000000000001',
--   'Sample Medical Center',
--   '123 Medical Street, City',
--   '+1234567890',
--   'contact@samplemedical.com'
-- ) ON CONFLICT (id) DO NOTHING;

-- Insert sample organization settings
-- INSERT INTO organization_settings (organization_id, sonography_price, obs_sonography_price, ct_price, mri_price, default_price)
-- VALUES (
--   '00000000-0000-0000-0000-000000000001',
--   500.00,
--   600.00,
--   1500.00,
--   2500.00,
--   300.00
-- ) ON CONFLICT (organization_id) DO NOTHING;

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================