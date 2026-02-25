-- UltraCare Backend: Referral Doctors and Report Management
-- This migration adds the referral_doctors table and updates case_reports table

-- Create referral_doctors table
CREATE TABLE IF NOT EXISTS referral_doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  doctor_name TEXT NOT NULL,
  hospital_name TEXT NOT NULL,
  designation TEXT,
  referral_percentage DECIMAL(5,2) NOT NULL CHECK (referral_percentage >= 0 AND referral_percentage <= 100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_referral_doctors_org ON referral_doctors(organization_id);
CREATE INDEX IF NOT EXISTS idx_referral_doctors_name ON referral_doctors(doctor_name);
CREATE INDEX IF NOT EXISTS idx_referral_doctors_hospital ON referral_doctors(hospital_name);

-- Add unique constraint to prevent duplicate doctors within same organization
CREATE UNIQUE INDEX IF NOT EXISTS idx_referral_doctors_unique 
  ON referral_doctors(organization_id, doctor_name, hospital_name);

-- Add new columns to case_reports table for image and description
-- (if they don't already exist)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='case_reports' AND column_name='image_url') THEN
    ALTER TABLE case_reports ADD COLUMN image_url TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='case_reports' AND column_name='description') THEN
    ALTER TABLE case_reports ADD COLUMN description TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='case_reports' AND column_name='updated_at') THEN
    ALTER TABLE case_reports ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
  END IF;
END $$;

-- Add index on cases.referred_by for faster referral lookups
CREATE INDEX IF NOT EXISTS idx_cases_referred_by ON cases(referred_by);

-- Add index on cases.created_at for date range queries
CREATE INDEX IF NOT EXISTS idx_cases_created_at ON cases(created_at);

-- Add composite index for organization + date queries (for collection reports)
CREATE INDEX IF NOT EXISTS idx_cases_org_date ON cases(organization_id, created_at);

-- Comments for documentation
COMMENT ON TABLE referral_doctors IS 'Stores information about doctors and hospitals that refer patients';
COMMENT ON COLUMN referral_doctors.doctor_name IS 'Name of the referring doctor';
COMMENT ON COLUMN referral_doctors.hospital_name IS 'Name of the hospital the doctor is associated with';
COMMENT ON COLUMN referral_doctors.designation IS 'Specialization or designation of the doctor';
COMMENT ON COLUMN referral_doctors.referral_percentage IS 'Percentage of case amount to be paid as referral fee';

COMMENT ON COLUMN case_reports.image_url IS 'URL to uploaded report image (optional)';
COMMENT ON COLUMN case_reports.description IS 'Additional description or notes for the report';
