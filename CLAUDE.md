## Database (Drizzle ORM)
UltraCare uses **Drizzle ORM** for database operations. We follow a **Dual-Path Execution Strategy** to maintain compatibility with the existing Supabase-based test suite.

### Dual-Path Strategy
When implementing or modifying services, use the following pattern:
```typescript
const envObj = (supabase as any).env || env;
if (isDrizzleEnabled(envObj)) {
  const db = getDrizzle(envObj);
  // Drizzle logic here
}
// Legacy Supabase fallback here (required for tests)7
```
- **Drizzle DB Access**: Use `getDrizzle(env)` from `../db/drizzle`.
- **Supabase Client**: Keep `@supabase/supabase-js` EXCLUSIVELY for Auth operations (e.g., `supabase.auth.signInWithPassword`) and for the legacy fallback path.
- **Organization Filters**: Always apply explicit `.where(eq(schema.organizationId, ...))` filters on multi-tenant tables.

## Database Migrations
Migration files live in `migrations/` (SQL) and are managed via Drizzle Kit.

| Task | Command |
|------|---------|
| Generate Migration | `npx drizzle-kit generate` |
| Apply Migrations | `npx drizzle-kit migrate` (via wrangler in prod) |
| Introspect Schema | `npx drizzle-kit introspect` |

### Legacy Supabase Commands (Reference Only)
| Task | Command |
|------|---------|
| Install Supabase CLI | `brew install supabase/tap/supabase` |
| Capture initial schema | `npx supabase db diff --schema public > migrations/001_initial_schema.sql` |
| Apply all migrations | `npx supabase db push` |

**Naming convention:** `NNN_short_description.sql` (e.g. `002_add_case_sequence.sql`)
