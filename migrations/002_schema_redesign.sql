-- ============================================================================
-- UltraCare Backend: Schema Redesign Migration
-- ============================================================================
-- Changes:
-- 1. Add username + salary to profiles (staff)
-- 2. Expand patient demographics (age_years, age_months, last_intercourse_date)
-- 3. Align service types with client requirements
-- 4. Create report_documents table (multiple files per report)
-- 5. Add staff_names list to organizations
-- ============================================================================

-- ============================================================================
-- 1. PROFILES: USERNAME + SALARY
-- ============================================================================
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS salary DECIMAL(10,2);

-- Unique username per organization (only where username is set, i.e. staff)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_org
  ON profiles(organization_id, username)
  WHERE username IS NOT NULL;

COMMENT ON COLUMN profiles.username IS 'Username for staff login (staff only, not used by doctors)';
COMMENT ON COLUMN profiles.salary IS 'Monthly salary for staff members (staff only)';

-- ============================================================================
-- 2. PATIENTS: EXPANDED DEMOGRAPHICS
-- ============================================================================
ALTER TABLE patients ADD COLUMN IF NOT EXISTS age_years INTEGER CHECK (age_years >= 0);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS age_months INTEGER CHECK (age_months >= 0 AND age_months < 12);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS last_intercourse_date DATE;

COMMENT ON COLUMN patients.age_years IS 'Patient age in complete years';
COMMENT ON COLUMN patients.age_months IS 'Remaining months beyond complete years (0-11)';
COMMENT ON COLUMN patients.last_intercourse_date IS 'Last intercourse date (female patients, sonography only)';

-- ============================================================================
-- 3. CASES: EXPAND SERVICE TYPE CONSTRAINT
-- ============================================================================
-- Drop the old constraint first
ALTER TABLE cases DROP CONSTRAINT IF EXISTS cases_service_type_check;

-- Add new constraint with client's service types
ALTER TABLE cases ADD CONSTRAINT cases_service_type_check
  CHECK (service_type IN ('Sonography', 'Obs. Sonography', 'C.T.', 'M.R.I.', 'X-Ray', 'N.A.'));

-- Migrate existing data from old enum values to new ones
UPDATE cases SET service_type = 'X-Ray' WHERE service_type = 'xray';
UPDATE cases SET service_type = 'C.T.' WHERE service_type = 'ct';
UPDATE cases SET service_type = 'M.R.I.' WHERE service_type = 'mri';
UPDATE cases SET service_type = 'Sonography' WHERE service_type = 'ultrasound';

-- ============================================================================
-- 4. ORGANIZATIONS: STAFF NAMES DROPDOWN LIST
-- ============================================================================
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS staff_names TEXT[] DEFAULT '{}';

COMMENT ON COLUMN organizations.staff_names IS 'List of staff names for the serving-staff dropdown (not linked to auth accounts)';

-- ============================================================================
-- 5. REPORT DOCUMENTS TABLE (one-to-many: multiple files per report)
-- ============================================================================
CREATE TABLE IF NOT EXISTS report_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES case_reports(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT,
  file_size BIGINT,
  content_type TEXT,
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_docs_report ON report_documents(report_id);

COMMENT ON TABLE report_documents IS 'Stores multiple file URLs (images, DICOM, PDF) per case report';

-- Enable RLS
ALTER TABLE report_documents ENABLE ROW LEVEL SECURITY;

-- RLS: Users can read report documents for cases in their organization
CREATE POLICY "Users can read org report documents"
  ON report_documents FOR SELECT
  USING (
    report_id IN (
      SELECT cr.id FROM case_reports cr
      JOIN cases c ON cr.case_id = c.id
      WHERE c.organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- RLS: Users can manage report documents for cases in their organization
CREATE POLICY "Users can manage report documents"
  ON report_documents FOR ALL
  USING (
    report_id IN (
      SELECT cr.id FROM case_reports cr
      JOIN cases c ON cr.case_id = c.id
      WHERE c.organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- ============================================================================
-- 6. CASE REPORTS: EXPAND TYPE CONSTRAINT
-- ============================================================================
ALTER TABLE case_reports DROP CONSTRAINT IF EXISTS case_reports_type_check;
ALTER TABLE case_reports ADD CONSTRAINT case_reports_type_check
  CHECK (type IN ('Sonography', 'Obs. Sonography', 'C.T.', 'M.R.I.', 'X-Ray', 'N.A.'));

-- Migrate existing report types
UPDATE case_reports SET type = 'X-Ray' WHERE type = 'xray' OR type = 'radiology';
UPDATE case_reports SET type = 'C.T.' WHERE type = 'ct' OR type = 'lab';
UPDATE case_reports SET type = 'M.R.I.' WHERE type = 'mri' OR type = 'clinical';
UPDATE case_reports SET type = 'Sonography' WHERE type = 'ultrasound' OR type = 'other';

-- ============================================================================
-- 7. ORGANIZATION SETTINGS: ALIGN PRICING WITH NEW SERVICE TYPES
-- ============================================================================
-- The table already has sonography_price, obs_sonography_price, ct_price,
-- mri_price, xray_price, ultrasound_price, default_price columns.
-- These map naturally to the new service types. No structural change needed.

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
