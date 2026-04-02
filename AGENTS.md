# UltraCare Backend — Agent Guidelines

Cloudflare Workers backend using Hono.js, TypeScript (ESM), Supabase, and Jest.

## Commands
```bash
npm run dev              # Local dev server (Wrangler, port 8000)
npm run build            # TypeScript compilation (tsc)
npm run deploy           # Deploy to Cloudflare Workers
npm test                 # Run all tests once
npm run test:watch       # Watch mode for TDD
npm run test:coverage    # Run with coverage report (enforces 90%+ thresholds)
npm test -- path/to/file # Run a single test file
npm test -- -t "pattern" # Run tests matching a name pattern
```

## Code Style

### Imports & Formatting
- Use ES module imports (`import ... from "..."`)
- Group imports: external packages → internal modules → relative paths
- No unused imports; remove immediately
- No comments unless explaining non-obvious business logic or HIPAA constraints

### Types & Naming
- Strict TypeScript; no `any` unless unavoidable (prefer `unknown` + type narrowing)
- PascalCase for types/interfaces, camelCase for variables/functions
- Suffix Zod schemas with `Schema` (e.g., `AuthLoginSchema`)
- Export named functions; avoid default exports except for Hono app/worker entry

### Error Handling
- Use `captureServiceError(err, "serviceName", { step, context })` for all service errors
- NEVER catch and swallow errors silently
- Global catch-all is `app.onError` — DO NOT refactor it to use `captureServiceError` (documented exception: no service tag available)
- HIPAA: Never send PII (names, emails, patient data) to Sentry. `sendDefaultPii: false` is enforced.

### Zod Validation
- All incoming payloads validated with Zod schemas in `src/schemas/`
- Use `safeParse()` in tests; let controllers handle validation errors
- Keep schemas co-located with their domain (auth, case, referral, etc.)

## Testing Conventions

### Structure
- Tests live in `src/__tests__/` mirroring `src/` structure
- Naming: `describe("unit") → it("scenario_expected_result")`
- Pattern: Arrange → Act → Assert

### Mocking Strategy
- Mock external services (Supabase, email, OCI, KV) — never hit real APIs
- Use `jest.mock()` inline per file; `__mocks__/` for global module stubs
- Controller tests mock the service layer: `jest.mock("../../services/...")`
- Mock context factory: `const ctx = makeCtx() as any` with `req.param`, `req.json`, `get`, `json`
- Always test: happy path, service error, missing inputs, edge cases, throw paths

### Coverage Rules
- Target: 100% statements/functions/lines, 100% branches where practical
- Defensive `if (column)` or `|| ''` fallbacks are acceptable at 90%+ if untestable
- Do not remove defensive checks just to hit 100% branch coverage

## Architecture Patterns

### Request Flow
`Route → Controller → Service → Supabase/External`
- Controllers: HTTP layer only (params, body, response formatting)
- Services: Business logic, DB queries, external API calls
- Middleware: Auth, rate limiting, audit logging, body limits

### Cloudflare Workers Specifics
- Access env vars via `c.env`, NOT `process.env`
- Secrets managed via Wrangler (`wrangler secret put KEY`)
- Rate limiting uses Cloudflare KV; fails open if KV unavailable
- `testEnvironment` must remain `node` — jsdom breaks Worker APIs

## Constraints
- DO NOT change `testEnvironment` from `node`
- DO NOT add `console.log` for debugging — use Sentry or remove before commit
- DO NOT commit `.env` files, secrets, or `wrangler.toml` credentials
- DO NOT modify `app.onError` — it's the intentional exception to error handling rules
- Keep `jest.config.ts` in CJS mode (`useESM: false`)
- Do not touch source files when asked to only add/fix tests

## Environment Variables
See `CLAUDE.md` for full list. Key vars:
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`, `EMAIL_FROM`
- `SENTRY_DSN`, `SENTRY_RELEASE`
- `OCI_*` (Oracle Cloud Storage)
- `RATE_LIMIT_KV` (Cloudflare KV binding)
