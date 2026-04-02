# Database Migrations

This directory contains sequential SQL migration files for the UltraCare Supabase schema.

## Naming Convention

```
NNN_short_description.sql
```

- `NNN` — zero-padded sequence number (e.g. `001`, `002`, `003`)
- `short_description` — snake_cased summary of the change

**Examples:**
- `001_initial_schema.sql`
- `002_add_case_sequence.sql`
- `003_add_form_f_fields.sql`

---

## Applying Migrations

Push all pending migrations to the connected Supabase project:

```bash
npx supabase db push
```

---

## Generating a New Migration (Schema Diff)

After making changes to your local Supabase schema, capture the diff as a new migration:

```bash
npx supabase db diff --schema public > migrations/NNN_description.sql
```

Replace `NNN_description` with the next number and a short description of the change.

---

## First-Time Setup

To capture the current live schema as the initial migration baseline:

```bash
npx supabase db diff --schema public > migrations/001_initial_schema.sql
```

This only needs to be run once, and the resulting file should be committed to the repository.

---

## Notes

- Always commit migration files alongside the code changes that require them.
- Never edit a migration file that has already been applied to production.
- For rollbacks, create a new reverse migration (e.g. `004_rollback_xyz.sql`) — do not delete existing files.
