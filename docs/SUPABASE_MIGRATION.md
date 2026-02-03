# Supabase Database Migration Guide

## What is a Database Migration?

A database migration is a controlled way to make changes to your database schema (structure). Think of it as version control for your database.

### Why Migrations?

- **Trackable**: Every change is documented
- **Reversible**: You can roll back if needed
- **Repeatable**: Same changes can be applied to dev, staging, and production
- **Safe**: Changes are tested before going live

## What the Migration Does

The file `migrations/add_referral_system.sql` makes the following changes to your Supabase database:

1. **Creates `referral_doctors` table**
   - Stores information about doctors who refer patients to you
   - Tracks their name, hospital, designation, referral percentage
   - Linked to your organization

2. **Enhances `case_reports` table**
   - Adds `image_url` column (store report image URLs)
   - Adds `description` column (additional notes)
   - Adds `updated_at` column (track when reports are modified)

3. **Creates Performance Indexes**
   - Index on `referred_by` field for faster lookups
   - Index on `created_at` for date range queries

## How to Apply the Migration

### Method 1: Supabase Dashboard (Recommended for Beginners)

1. **Open Supabase Dashboard**
   - Go to https://supabase.com
   - Login to your account
   - Select your UltraCare project

2. **Navigate to SQL Editor**
   - Click on "SQL Editor" in the left sidebar
   - Click "New Query"

3. **Paste Migration Content**
   - Open `migrations/add_referral_system.sql`
   - Copy all contents
   - Paste into the SQL Editor

4. **Run the Migration**
   - Click "Run" button (or press Cmd/Ctrl + Enter)
   - Wait for success message
   - Check for any errors

5. **Verify Tables**
   - Go to "Table Editor" in sidebar
   - You should see new `referral_doctors` table
   - Check `case_reports` table has new columns

### Method 2: Command Line (for Advanced Users)

If you have `psql` installed:

```bash
# Get your database URL from Supabase Dashboard
# Settings > Database > Connection String (Direct)

# Run migration
psql "postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres" < migrations/add_referral_system.sql
```

### Method 3: Supabase CLI

```bash
# Install Supabase CLI (if not installed)
npm install -g supabase

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref YOUR_PROJECT_REF

# Apply migration
supabase db push

# Or manually run the migration file
supabase db execute -f migrations/add_referral_system.sql
```

## Verification Steps

After running the migration, verify it worked:

### 1. Check Tables Exist

In Supabase Dashboard > Table Editor:
- [ ] `referral_doctors` table exists
- [ ] `case_reports` has `image_url` column
- [ ] `case_reports` has `description` column
- [ ] `case_reports` has `updated_at` column

### 2. Test with SQL

Run this in SQL Editor:

```sql
-- Check referral_doctors table
SELECT * FROM referral_doctors LIMIT 1;

-- Check case_reports columns
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'case_reports';

-- Check indexes
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename IN ('referral_doctors', 'case_reports', 'cases');
```

### 3. Test API

After migration, test creating a referral doctor:

```bash
curl -X POST http://127.0.0.1:3000/referral/doctors \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "doctorName": "Dr. Test",
    "hospitalName": "Test Hospital",
    "designation": "Radiologist",
    "referralPercentage": 10
  }'
```

## Understanding the Migration File

### Referral Doctors Table Structure

```sql
referral_doctors (
  id UUID PRIMARY KEY,              -- Unique identifier
  organization_id UUID,             -- Links to your org
  doctor_name TEXT,                 -- Referring doctor's name
  hospital_name TEXT,               -- Their hospital
  designation TEXT,                 -- Their designation
  referral_percentage NUMERIC,      -- Commission % (0-100)
  created_at TIMESTAMP,             -- When added
  updated_at TIMESTAMP              -- Last modified
)
```

### Case Reports Enhancements

```sql
ALTER TABLE case_reports ADD COLUMN image_url TEXT;
ALTER TABLE case_reports ADD COLUMN description TEXT;
ALTER TABLE case_reports ADD COLUMN updated_at TIMESTAMP;
```

### Performance Indexes

```sql
-- Makes queries filtering by referred_by faster
CREATE INDEX idx_cases_referred_by ON cases(referred_by);

-- Makes date range queries faster
CREATE INDEX idx_cases_created_at ON cases(created_at);
```

## Common Issues and Solutions

### Issue: "relation already exists"

**Cause**: Migration was already run

**Solution**: This is usually fine. It means the tables already exist.

If you need to re-run:
```sql
-- Drop tables first (WARNING: This deletes data!)
DROP TABLE IF EXISTS referral_doctors CASCADE;

-- Then re-run migration
```

### Issue: "permission denied"

**Cause**: User doesn't have permission to create tables

**Solution**: Make sure you're using the `postgres` role or service_role key

### Issue: "column already exists"

**Cause**: Columns were added previously

**Solution**: This is fine. You can continue.

To reset:
```sql
-- Remove columns (WARNING: This deletes data!)
ALTER TABLE case_reports DROP COLUMN IF EXISTS image_url;
ALTER TABLE case_reports DROP COLUMN IF EXISTS description;
ALTER TABLE case_reports DROP COLUMN IF EXISTS updated_at;

-- Then re-run migration
```

## Rollback (Undo) the Migration

If you need to reverse the changes:

```sql
-- Drop the referral table
DROP TABLE IF EXISTS referral_doctors CASCADE;

-- Remove added columns from case_reports
ALTER TABLE case_reports DROP COLUMN IF EXISTS image_url;
ALTER TABLE case_reports DROP COLUMN IF EXISTS description;
ALTER TABLE case_reports DROP COLUMN IF EXISTS updated_at;

-- Drop indexes
DROP INDEX IF EXISTS idx_cases_referred_by;
DROP INDEX IF EXISTS idx_cases_created_at;
DROP INDEX IF EXISTS idx_referral_doctors_org;
```

## Best Practices

1. **Backup First**: Always backup your database before migrations
2. **Test in Development**: Run migrations on dev environment first
3. **Read the Migration**: Understand what it does before running
4. **Verify After**: Check that everything works as expected
5. **Document Changes**: Keep notes of when migrations were applied

## Next Steps After Migration

1. ✅ Verify tables created
2. ✅ Test API endpoints
3. ✅ Check data appears correctly in dashboard
4. ✅ Monitor for any errors in application
5. ✅ Document migration in your project notes

## Support

If you encounter issues:
- Check Supabase logs: Dashboard > Logs
- Review migration file for syntax errors
- Ensure database permissions are correct
- Contact Supabase support if needed
