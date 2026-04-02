# UltraCare Backend — Environment Variables

This document lists all environment variables required for the UltraCare backend application.

## Core Settings
- `ENVIRONMENT`: The deployment environment (`production`, `staging`, `development`).
- `APP_ENV`: (Optional) Alternate environment flag used locally.

## Supabase
- `SUPABASE_URL`: The URL for the Supabase project.
- `SUPABASE_ANON_KEY`: The public anonymous key for Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: The secret service role key with full admin access.

## Email & Notifications (Resend)
- `RESEND_API_KEY`: API key for sending transactional emails via Resend.
- `RESEND_API_URL`: The base URL for the Resend REST API (e.g., `https://api.resend.com/emails`).
- `EMAIL_FROM`: The default sender email address (e.g., `UltraCare <noreply@ultracare.app>`).
- `TEAM_INBOX`: The admin inbox where contact form submissions are sent (default: `ultracare@nexeo-security.tech`).
- `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_ADDRESS` / `EMAIL_APP_PASSWORD`: Legacy or alternative SMTP credentials.

## Storage (Oracle Cloud Infrastructure)
- `OCI_TENANCY_ID`: Tenancy OCID for Oracle Cloud.
- `OCI_USER_ID`: User OCID for Oracle Cloud.
- `OCI_FINGERPRINT`: Public key fingerprint for API authentication.
- `OCI_PRIVATE_KEY`: Private RSA key content for API authentication.
- `OCI_REGION`: Deployment region for the object storage bucket (e.g., `ap-mumbai-1`).
- `OCI_NAMESPACE`: Storage namespace identifier.
- `OCI_BUCKET_NAME`: Name of the storage bucket for uploads (e.g., `UltraCare-assets`).

## Error Monitoring
- `SENTRY_DSN`: The Sentry connection URL for capturing backend exceptions.
- `SENTRY_RELEASE`: (Optional) Git commit SHA or release tag matching the deployed version.

## Rate Limiting
- `RATE_LIMIT_KV`: Binding to a Cloudflare Workers KV namespace. Ensure `RATE_LIMIT_KV` is bound in `wrangler.toml`.

## Database Migrations

Migration files live in `migrations/`. See [migrations/README.md](migrations/README.md) for full details.

**Quick reference:**

| Task | Command |
|------|---------|
| Install Supabase CLI | `brew install supabase/tap/supabase` |
| Capture initial schema | `npx supabase db diff --schema public > migrations/001_initial_schema.sql` |
| Apply all migrations | `npx supabase db push` |
| Create a new migration | `npx supabase db diff --schema public > migrations/NNN_description.sql` |

**Naming convention:** `NNN_short_description.sql` (e.g. `002_add_case_sequence.sql`)
