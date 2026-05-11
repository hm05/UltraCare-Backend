# Architecture

> UltraCare Backend — HIPAA-compliant medical case management API

---

## System Overview

UltraCare Backend is a serverless, edge-deployed REST API that powers a medical case management platform. It handles electronic Protected Health Information (ePHI) with strict security, audit logging, and regulatory compliance requirements.

```
┌─────────────────────────────────────────────────────────────────┐
│                        Clients                                  │
│   React SPA (ultracare.pages.dev)  ·  Mobile  ·  Admin Panel    │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTPS
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│                  Cloudflare Workers (Edge)                       │
│                                                                  │
│  ┌────────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │   Sentry   │  │   Hono   │  │ Drizzle  │  │   Backblaze  │  │
│  │  Wrapper   │→ │   App    │→ │   ORM    │  │   B2 (S3)    │  │
│  └────────────┘  └──────────┘  └──────────┘  └──────────────┘  │
└──────────┬────────────┬────────────┬────────────────┬───────────┘
           │            │            │                │
           ▼            ▼            ▼                ▼
      Sentry.io    Cloudflare    Neon Postgres    Backblaze B2
      (errors)     KV (rate     (database)       (file storage)
                   limiting)
```

---

## Technology Stack

| Layer           | Technology                        | Purpose                              |
| --------------- | --------------------------------- | ------------------------------------ |
| **Runtime**     | Cloudflare Workers                | Edge compute, global low-latency     |
| **Framework**   | Hono v4                           | Lightweight HTTP framework           |
| **Database**    | Neon Serverless Postgres          | Managed Postgres with HTTP driver    |
| **ORM**         | Drizzle ORM                       | Type-safe SQL queries                |
| **Validation**  | Zod v4                            | Request body/param validation        |
| **Storage**     | Backblaze B2 (S3-compatible)      | File uploads (reports, images)       |
| **Auth**        | Custom JWT (Web Crypto API)       | Stateless token authentication       |
| **Rate Limit**  | Cloudflare KV                     | Distributed rate limiting            |
| **Monitoring**  | Sentry (Cloudflare SDK)           | Error tracking with PII scrubbing    |
| **Email**       | Resend API                        | Transactional email delivery         |
| **CI/CD**       | GitHub Actions → Wrangler Deploy  | Automated deployments                |
| **Language**    | TypeScript (strict mode)          | End-to-end type safety               |

---

## Request Lifecycle

Every incoming request follows a deterministic pipeline through the middleware chain and into the layered application core.

```
                           HTTP Request
                               │
                               ▼
                    ┌──────────────────┐
                    │   worker.ts      │  Sentry.withSentry() wrapper
                    │   (Entry Point)  │  • Initializes Sentry SDK
                    │                  │  • PII scrubbing in beforeSend
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │     app.ts       │  Hono Application
                    │  (Middleware)    │
                    └────────┬─────────┘
                             │
            ┌────────────────┼────────────────────┐
            │                │                    │
            ▼                ▼                    ▼
    ┌──────────────┐ ┌──────────────┐  ┌──────────────────┐
    │  Request ID  │ │   Security   │  │    Audit Log     │
    │  (all paths) │ │   Headers    │  │   (/api/* only)  │
    └──────────────┘ └──────────────┘  └──────────────────┘
            │                │                    │
            └────────────────┼────────────────────┘
                             │
            ┌────────────────┼──────────────────┐
            │                │                  │
            ▼                ▼                  ▼
    ┌──────────────┐ ┌──────────────┐  ┌───────────────┐
    │   CORS       │ │  Body Limit  │  │  Pretty JSON  │
    └──────────────┘ └──────────────┘  └───────────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   Route Handler  │  routes/{feature}.ts
                    │                  │  • Auth middleware (JWT)
                    │                  │  • Role guards
                    │                  │  • Rate limiters
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   Controller     │  controllers/{feature}Controller.ts
                    │                  │  • Request validation (Zod)
                    │                  │  • Orchestration logic
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │    Service       │  services/{feature}Service.ts
                    │                  │  • Business logic
                    │                  │  • Data transformations
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   Repository     │  db/repository.ts
                    │                  │  • Drizzle query builder
                    │                  │  • organizationId filtering
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │  Neon Postgres   │  db/schema.ts
                    │   (Database)     │  • 14 tables
                    └──────────────────┘
```

### Middleware Chain Order

Applied globally or scoped, in this exact order:

| #   | Middleware           | Scope      | Purpose                                        |
| --- | -------------------- | ---------- | ---------------------------------------------- |
| 1   | `requestId`          | `*`        | Assigns UUID, sets Sentry tag                  |
| 2   | `secureHeaders`      | `*`        | HSTS, X-Content-Type-Options, X-Frame-Options  |
| 3   | `auditLog`           | `/api/*`   | HIPAA §164.312(b) compliance audit trail       |
| 4   | `prettyJSON`         | `*`        | Formatted JSON responses                       |
| 5   | `cors`               | `/api/*`   | Whitelisted origins with credentials           |
| 6   | `bodyLimit`          | `/api/*`   | Per-endpoint payload size limits               |
| 7   | `authMiddleware`     | Per-route  | JWT verification, sets `c.get("user")`         |
| 8   | `doctorOnly/staffOnly` | Per-route | Role-based access control                    |
| 9   | `rateLimitLogin/Register` | Per-route | KV-backed IP rate limiting              |

---

## Layered Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Routes Layer                        │
│  Thin HTTP binding — method + path → controller call    │
│  Auth/role guards applied here                          │
├─────────────────────────────────────────────────────────┤
│                   Controllers Layer                     │
│  Request validation (Zod), response formatting          │
│  Orchestrates 1+ service calls                          │
│  Never touches the database directly                    │
├─────────────────────────────────────────────────────────┤
│                    Services Layer                       │
│  Pure business logic, data transformations              │
│  Calls repository or external APIs (B2, email)          │
│  Error capture via captureServiceError()                │
├─────────────────────────────────────────────────────────┤
│                   Repository Layer                      │
│  Drizzle ORM queries, always scoped by organizationId   │
│  No raw SQL — fully type-safe                           │
├─────────────────────────────────────────────────────────┤
│                    Schema Layer                         │
│  Drizzle table definitions, relations, types            │
│  Single source of truth for database shape              │
└─────────────────────────────────────────────────────────┘
```

### Layer Rules

- **Routes** know about HTTP (methods, paths, status codes) — nothing else.
- **Controllers** know about request/response shapes — never import Drizzle.
- **Services** contain all business rules — they are framework-agnostic.
- **Repository** is the only layer that touches the database.
- **Schema** defines the data model — no logic, no side effects.

---

## Directory Structure

```
src/
├── worker.ts                  # Cloudflare Workers entry point (Sentry wrapper)
├── app.ts                     # Hono app, middleware chain, global error handler
├── env.ts                     # Environment variable type definitions (Env interface)
│
├── routes/                    # HTTP route definitions
│   ├── index.ts               # Route registry (/api → feature routes)
│   ├── auth.ts                # /api/auth/* (login, register, password reset)
│   ├── case.ts                # /api/cases/* (CRUD, visits, documents, Form F)
│   ├── report.ts              # /api/reports/* (clinical reports, images)
│   ├── patient.ts             # /api/patients/* (search, chronology)
│   ├── organization.ts        # /api/organization/* (setup, settings, templates)
│   ├── dashboard.ts           # /api/dashboard/* (staff/doctor views)
│   ├── referral.ts            # /api/referral/* (referral doctors, reports)
│   ├── collection.ts          # /api/collection/* (financial collection reports)
│   ├── upload.ts              # /api/upload/* (file uploads to B2)
│   ├── contact.ts             # /api/contact (public contact form)
│   ├── log.ts                 # /api/logs (activity logs)
│   └── user.ts                # /api/user/* (profile, picture)
│
├── controllers/               # Request handling and validation
│   ├── authController.ts
│   ├── caseController.ts
│   ├── collectionController.ts
│   ├── contactController.ts
│   ├── dashboardController.ts
│   ├── logController.ts
│   ├── organizationController.ts
│   ├── patientController.ts
│   ├── referralController.ts
│   ├── reportController.ts
│   ├── reportExportController.ts
│   ├── staffController.ts
│   ├── uploadController.ts
│   └── userController.ts
│
├── services/                  # Business logic
│   ├── authService.ts         # JWT issuance, password hashing, refresh tokens
│   ├── caseService.ts         # Case lifecycle, visits, Form F generation
│   ├── collectionService.ts   # Revenue/collection aggregation & reporting
│   ├── contactService.ts      # Contact form processing
│   ├── dashboardService.ts    # Dashboard data aggregation
│   ├── logService.ts          # Activity log queries
│   ├── organizationService.ts # Org setup, settings, staff management
│   ├── patientService.ts      # Patient search, chronology
│   ├── referralService.ts     # Referral doctor management & analytics
│   ├── reportExportService.ts # PDF/Excel/HTML export generation
│   ├── reportService.ts       # Clinical report CRUD, image management
│   ├── staffService.ts        # Staff CRUD, attendance tracking
│   ├── uploadService.ts       # Backblaze B2 file operations
│   └── userService.ts         # User profile management
│
├── db/                        # Database layer
│   ├── schema.ts              # Drizzle table & relation definitions (14 tables)
│   ├── drizzle.ts             # Database client factory (getDrizzle)
│   └── repository.ts          # Shared query helpers
│
├── middleware/                # Hono middleware
│   ├── audit.ts               # Request ID + HIPAA audit logging
│   ├── auth.ts                # JWT authentication
│   ├── role.ts                # Role guards (doctorOnly, staffOnly)
│   ├── rateLimit.ts           # KV-backed rate limiting
│   └── bodyLimitConfig.ts     # Per-route body size limits
│
├── schemas/                   # Zod validation schemas
│   ├── auth.ts                # Login/register schemas
│   ├── case.ts                # Case creation/update schemas
│   ├── contact.ts             # Contact form schema
│   ├── organization.ts        # Org setup/settings schemas
│   └── referral.ts            # Referral doctor schemas
│
├── utils/                     # Shared utilities
│   ├── sentry.ts              # captureServiceError() helper
│   ├── crypto.ts              # JWT sign/verify, password hashing (Web Crypto)
│   ├── response.ts            # Standardized API response helpers
│   ├── b2Storage.ts           # Backblaze B2 S3 client
│   ├── mailer.ts              # Email sending (Resend API)
│   ├── pdfExport.ts           # PDF generation from HTML templates
│   ├── excelExport.ts         # Excel/XLSX generation
│   ├── formFGenerator.ts      # Form F (regulatory document) generator
│   └── financialYear.ts       # Indian financial year date utilities
│
├── views/                     # Handlebars templates (.hbs)
│   ├── report.html.hbs        # Clinical report HTML template
│   ├── patient-report-print.hbs
│   ├── collection-report.hbs
│   ├── collection-report-modified.hbs
│   ├── referral-dashboard.hbs
│   ├── referral-doctor-report.hbs
│   ├── form-f-template.hbs    # Regulatory Form F template
│   └── report.md.hbs          # Markdown report template
│
├── types/                     # TypeScript type definitions
│   ├── app.ts                 # AppBindings type for Hono context
│   └── raw-hbs.d.ts           # Handlebars template module declarations
│
└── __tests__/                 # Jest test suites
```

---

## Database Schema

14 tables with full relational integrity. All tables are scoped by `organizationId` for multi-tenant isolation.

```mermaid
erDiagram
    organizations ||--o{ users : has
    organizations ||--o{ doctors : has
    organizations ||--o{ staff : has
    organizations ||--o{ patients : has
    organizations ||--o{ cases : has
    organizations ||--o{ organization_settings : has
    organizations ||--o{ report_templates : has
    organizations ||--o{ referral_doctors : has
    organizations ||--o{ activity_logs : has
    organizations ||--o{ visits : has

    users ||--o{ refresh_tokens : has
    users ||--o| doctors : "is a"

    patients ||--o{ cases : has

    cases ||--o{ case_reports : has
    cases ||--o{ report_attachments : has
    cases ||--o{ visits : has

    case_reports ||--o{ report_attachments : has

    staff ||--o{ staff_attendance : has
    staff ||--o{ cases : attends

    referral_doctors ||--o{ cases : refers
```

### Key Tables

| Table                    | Purpose                                                 |
| ------------------------ | ------------------------------------------------------- |
| `organizations`          | Multi-tenant root entity (clinic/hospital)              |
| `users`                  | Authentication accounts (doctor, staff, admin roles)    |
| `doctors`                | Doctor profiles linked to users                         |
| `staff`                  | Staff members with attendance tracking                  |
| `patients`               | Patient demographics and medical history (ePHI)         |
| `cases`                  | Medical cases with service type, billing, referral data |
| `case_reports`           | Clinical reports (content, impressions, status)         |
| `report_attachments`     | Images/files attached to reports                        |
| `visits`                 | Follow-up visit records per case                        |
| `referral_doctors`       | External referring physicians with commission tracking  |
| `report_templates`       | Organization-specific report templates                  |
| `organization_settings`  | Services pricing and configuration                      |
| `activity_logs`          | Audit trail for user actions                            |
| `contact_requests`       | Public contact form submissions                         |

---

## Authentication & Authorization

### Authentication Flow

```
Client                      Worker                      Neon
  │                           │                           │
  │─── POST /api/auth/login ─→│                           │
  │    { email, password }     │                           │
  │                           │── verify password hash ──→│
  │                           │←── user + org data ───────│
  │                           │                           │
  │                           │── sign JWT (Web Crypto) ──│
  │                           │   payload: { sub, role,   │
  │                           │             orgId, exp }  │
  │                           │                           │
  │←── { accessToken,         │                           │
  │      refreshToken }       │                           │
  │                           │                           │
  │─── GET /api/cases ───────→│                           │
  │    Authorization: Bearer…  │                           │
  │                           │── authMiddleware:         │
  │                           │   verifyAccessToken()     │
  │                           │   c.set("user", {...})    │
  │                           │                           │
  │                           │── query with orgId ──────→│
  │←── { cases: [...] }       │←── results ──────────────│
```

### Role-Based Access Control

| Role       | Capabilities                                              |
| ---------- | --------------------------------------------------------- |
| `admin`    | Full access: org setup, staff management, all operations  |
| `doctor`   | Case management, reports, referrals, dashboards           |
| `staff`    | Limited access: case intake, attendance, basic operations |

Guards are applied per-route via `doctorOnly` and `staffOnly` middleware.

---

## Security Model

### HIPAA Compliance

| Requirement                      | Implementation                                           |
| -------------------------------- | -------------------------------------------------------- |
| **Audit Controls (§164.312(b))** | `auditLog` middleware on all `/api/*` routes             |
| **Access Controls (§164.312(a))** | JWT auth + role guards + organizationId isolation       |
| **Transmission Security (§164.312(e))** | HTTPS enforced, HSTS header with preload          |
| **PII Protection**               | Sentry `beforeSend` strips request bodies, cookies, auth headers |
| **Error Logging**                | `captureServiceError()` — never logs patient data        |

### Security Headers

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

### Rate Limiting

- **Registration:** 5 attempts per IP per 10 minutes
- **Login:** 10 attempts per IP per 10 minutes
- **Storage:** Cloudflare KV (shared across all Worker isolates)
- **Failure mode:** Fail-open (if KV unavailable, requests are allowed)

---

## External Integrations

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│   Neon       │     │  Backblaze   │     │   Resend     │
│  Postgres    │     │     B2       │     │   (Email)    │
│              │     │              │     │              │
│  • Database  │     │  • Reports   │     │  • Report    │
│  • Migrations│     │  • Images    │     │    delivery  │
│  • HTTP wire │     │  • Documents │     │  • Contact   │
│    protocol  │     │  • S3 API    │     │    forms     │
└──────┬───────┘     └──────┬───────┘     └──────┬───────┘
       │                    │                    │
       └────────────────────┼────────────────────┘
                            │
                    ┌───────▼───────┐
                    │  Cloudflare   │
                    │   Workers     │
                    └───────┬───────┘
                            │
              ┌─────────────┼─────────────┐
              │             │             │
       ┌──────▼──────┐  ┌──▼───┐  ┌─────▼─────┐
       │   Sentry    │  │  KV  │  │ Cloudflare │
       │  (Errors)   │  │      │  │   Logs     │
       └─────────────┘  └──────┘  └───────────┘
```

---

## Multi-Tenancy

UltraCare uses **application-level multi-tenancy** (shared database, logical isolation):

- Every table with tenant-scoped data has an `organizationId` foreign key.
- The JWT payload includes `orgId`, which is extracted by `authMiddleware`.
- **Every query** in the repository/service layer filters by `organizationId`.
- There is no database-level RLS — isolation is enforced in application code.

```typescript
// Example: all case queries are scoped
const cases = await db
  .select()
  .from(schema.cases)
  .where(eq(schema.cases.organizationId, user.organizationId));
```

---

## Error Handling Strategy

```
┌──────────────────────────────────────────────────────────┐
│                    Error Sources                         │
│                                                          │
│  Services → captureServiceError(err, "serviceName")      │
│             • Logs to console (Cloudflare Logs)          │
│             • Sends to Sentry with service tag           │
│                                                          │
│  app.onError → Sentry.captureException(err)              │
│                • Catch-all for uncategorized errors       │
│                • Returns generic 500 to client            │
│                • ONLY place raw captureException is used  │
│                                                          │
│  Sentry beforeSend → PII scrubbing                       │
│                      • Strips request bodies             │
│                      • Removes auth headers              │
│                      • Reduces user to ID only           │
└──────────────────────────────────────────────────────────┘
```

---

## Deployment Architecture

### Environments

| Environment   | Trigger                  | URL                              |
| ------------- | ------------------------ | -------------------------------- |
| **Local dev** | `npm run dev`            | `http://localhost:8787`          |
| **Staging**   | Push to `stage` branch   | Cloudflare Workers (stage env)   |
| **Production**| Push to `main` branch    | Cloudflare Workers (production)  |

### CI/CD Pipeline

```
Push to main/stage
       │
       ▼
GitHub Actions (deploy-wrangler.yml)
       │
       ├── Checkout code
       ├── Setup Node 20
       ├── npm install
       ├── Install Wrangler
       └── wrangler deploy --env {stage|production}
```

### Secrets Management

- **Non-secret vars:** `wrangler.toml` `[vars]` section
- **Secrets:** `npx wrangler secret put <KEY>` (encrypted at rest)
- **Local dev:** `.dev.vars` file (gitignored)

---

## Key Design Decisions

| Decision                              | Rationale                                                    |
| ------------------------------------- | ------------------------------------------------------------ |
| **Cloudflare Workers over Node.js**   | Edge latency, no cold starts, built-in DDoS protection      |
| **Neon over self-hosted Postgres**    | Serverless-native, HTTP wire protocol compatible with Workers |
| **Drizzle over Prisma**              | Lighter bundle, no binary engine, better Workers compatibility |
| **Custom JWT over Clerk/Auth0**      | Minimize third-party ePHI exposure, full control over tokens |
| **Backblaze B2 over Cloudflare R2**  | Cost-effective for medical image storage at scale            |
| **KV-backed rate limiting**          | Distributed across all Worker isolates, no external deps     |
| **Fail-open rate limiting**          | Availability over protection — never lock out doctors/staff  |
| **Application-level multi-tenancy** | Simpler ops, single database, sufficient for current scale   |

---

## Constraints

| Constraint                      | Limit                                                        |
| ------------------------------- | ------------------------------------------------------------ |
| **Memory per request**          | 128 MB                                                       |
| **CPU time per request**        | 30 seconds                                                   |
| **No filesystem access**        | Use KV, R2, or external storage (B2)                         |
| **No long-running connections** | HTTP-based Neon driver (no persistent TCP/WebSocket pools)   |
| **Bundle size**                 | Compressed Worker script must be < 10 MB                     |
