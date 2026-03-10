# ⚠️ CRITICAL: Migration Order

## Error You're Seeing

```
ERROR: 42703: column cr.clinical_indication does not exist
ERROR: 42703: column cr.report_type does not exist
```

## Root Cause

You tried to run migration 007 BEFORE migration 006. Migration 007 depends on columns created by migration 006.

## ✅ Correct Order

### Step 1: Run Migration 006 FIRST

**IMPORTANT**: Use the FIXED version if you're getting "report_type does not exist" error:

```sql
-- File: migrations/006_clinical_reporting_system_FIXED.sql (RECOMMENDED)
-- OR
-- File: migrations/006_clinical_reporting_system.sql (if report_type already exists)

-- This creates:
-- - report_type column (if missing)
-- - clinical_indication column
-- - last_edited_by column
-- - report_images table
-- - Other report-related columns
```

### Step 2: Run Migration 007 SECOND
```sql
-- File: migrations/007_visit_logging_and_report_linking.sql
-- This creates:
-- - visit_number column
-- - case_timeline view (which references columns from 006)
```

## 🔧 How to Fix

### Option 1: Start Fresh (Recommended)

1. **Drop the view that failed**:
```sql
DROP VIEW IF EXISTS case_timeline CASCADE;
DROP VIEW IF EXISTS complete_reports CASCADE;
```

2. **Run migration 006 FIXED**:
   - Open Supabase Dashboard → SQL Editor
   - Copy entire content of `006_clinical_reporting_system_FIXED.sql`
   - Paste and run
   - This version handles missing report_type column

3. **Run migration 007**:
   - Copy entire content of `007_visit_logging_and_report_linking.sql`
   - Paste and run

### Option 2: Fix Partial Application

If migration 007 partially applied, first clean up:

```sql
-- Drop the failed view
DROP VIEW IF EXISTS case_timeline CASCADE;

-- Drop the trigger if it was created
DROP TRIGGER IF EXISTS trigger_auto_increment_visit_number ON case_visits;
DROP FUNCTION IF EXISTS auto_increment_visit_number();

-- Now run migration 006, then 007
```

## 🧪 Verify After Running

After running BOTH migrations in order, verify:

```sql
-- Check migration 006 columns exist
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'case_reports' 
  AND column_name IN ('clinical_indication', 'last_edited_by', 'status');
-- Should return 3 rows

-- Check report_images table exists
SELECT COUNT(*) FROM report_images;
-- Should return 0 or more (no error)

-- Check migration 007 columns exist
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'case_visits' 
  AND column_name IN ('visit_number', 'visit_type');
-- Should return 2 rows

-- Check view exists
SELECT * FROM case_timeline LIMIT 1;
-- Should return data or empty result (no error)
```

## 📋 Complete Migration Checklist

- [ ] Drop failed view: `DROP VIEW IF EXISTS case_timeline CASCADE;`
- [ ] Run migration 006 completely
- [ ] Verify 006 with test queries above
- [ ] Run migration 007 completely
- [ ] Verify 007 with test queries above
- [ ] Test API endpoints

## 🆘 Still Having Issues?

If you still see errors, check:

1. **Does case_reports table exist?**
```sql
SELECT * FROM case_reports LIMIT 1;
```

2. **What columns does it have?**
```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'case_reports'
ORDER BY ordinal_position;
```

3. **Does case_visits table exist?**
```sql
SELECT * FROM case_visits LIMIT 1;
```

Share the output and we can debug further.
