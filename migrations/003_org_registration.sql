-- ============================================================================
-- Migration 003: Add RLS INSERT policies for organizations & organization_settings
-- ============================================================================
-- These policies allow authenticated users to insert rows.
-- The registration flow currently uses the service-role (admin) client, so
-- these aren't strictly required, but they serve as a safety net for future use.

-- Allow authenticated users to insert a new organization
CREATE POLICY "Authenticated users can create organizations"
  ON organizations FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- Allow authenticated users to insert organization settings for their org
CREATE POLICY "Users can insert org settings for own org"
  ON organization_settings FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM profiles WHERE id = auth.uid()
    )
  );
