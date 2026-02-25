# Quick Migration Guide - FIXED VERSION

## 🎯 Use This SQL Instead

The original migration failed because your Supabase doesn't have an `organizations` table yet. This fixed version works without it!

## 📋 Steps to Run Migration

### 1. Open Supabase SQL Editor
- Go to your Supabase Dashboard
- Click **SQL Editor** in left sidebar
- Click **New Query**

### 2. Copy and Paste This SQL

Copy **ALL 75 lines** from below:

```sql
-- UltraCare Backend: Referral Doctors and Report Management
-- This migration adds the referral_doctors table and updates case_reports table
-- FIXED VERSION: Works without organizations table dependency

-- Create referral_doctors table (without organization_id constraint for now)
CREATE TABLE IF NOT EXISTS referral_doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID,  -- Will add constraint later if organizations table exists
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
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='case_reports') THEN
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
  END IF;
END $$;

-- Add indexes on cases table (if it exists)
DO $$ 
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='cases') THEN
    -- Add index on cases.referred_by for faster referral lookups
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cases_referred_by') THEN
      CREATE INDEX idx_cases_referred_by ON cases(referred_by);
    END IF;
    
    -- Add index on cases.created_at for date range queries
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cases_created_at') THEN
      CREATE INDEX idx_cases_created_at ON cases(created_at);
    END IF;
    
    -- Add composite index for organization + date queries (for collection reports)
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cases_org_date') THEN
      CREATE INDEX idx_cases_org_date ON cases(organization_id, created_at);
    END IF;
  END IF;
END $$;

-- Comments for documentation
COMMENT ON TABLE referral_doctors IS 'Stores information about doctors and hospitals that refer patients';
COMMENT ON COLUMN referral_doctors.doctor_name IS 'Name of the referring doctor';
COMMENT ON COLUMN referral_doctors.hospital_name IS 'Name of the hospital the doctor is associated with';
COMMENT ON COLUMN referral_doctors.designation IS 'Specialization or designation of the doctor';
COMMENT ON COLUMN referral_doctors.referral_percentage IS 'Percentage of case amount to be paid as referral fee';
```

### 3. Run the SQL
- Click **Run** button (or press Cmd/Ctrl + Enter)
- Wait for **Success** message ✅

### 4. Verify It Worked

Run this verification query:

```sql
-- Check if referral_doctors table was created
SELECT table_name 
FROM information_schema.tables 
WHERE table_name = 'referral_doctors';
```

You should see `referral_doctors` in the results.

## ✅ What This Migration Does

1. **Creates `referral_doctors` table** (without organizations dependency)
2. **Adds columns to `case_reports`** (if table exists):
   - `image_url` - Store report images
   - `description` - Additional notes
   - `updated_at` - Track modifications
3. **Creates performance indexes** (if tables exist):
   - Index on `cases.referred_by`
   - Index on `cases.created_at`  
   - Composite index on `cases.organization_id + created_at`

## 🔧 Key Differences from Original

- ✅ **No organizations constraint** - Removed `REFERENCES organizations(id)`
- ✅ **Safe to run** - Checks if tables exist before altering
- ✅ **Idempotent** - Can run multiple times safely
- ✅ **Works with minimal schema** - Only requires basic tables

## ⚠️ Important Notes

- This migration is **safe** even if some tables don't exist yet
- The `organization_id` field is kept for future use
- All operations use `IF NOT EXISTS` - won't break if already run
- Performance indexes will only be created if tables exist

## 📞 If You Still Get Errors

**Error: "table X does not exist"**
- This is likely fine - the migration skips tables that don't exist
- Check if `referral_doctors` was created successfully
- The case_reports and cases indexes are optional

**Error: "syntax error"**
- Make sure you copied ALL 75 lines
- Don't modify the SQL
- Try copying again from the file

## ✨ After Migration Success

You can test the referral system:

```bash
# Create a referral doctor
curl -X POST http://localhost:3000/referral/doctors \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "doctorName": "Dr. Test",
    "hospitalName": "Test Hospital",
    "designation": "Radiologist",
    "referralPercentage": 10
  }'
```

## 🚀 Next Steps

After successful migration:
1. ✅ Migration complete
2. [ ] Start implementing offline features (PWA + IndexedDB)
3. [ ] Test offline patient/case creation
4. [ ] Deploy to production
