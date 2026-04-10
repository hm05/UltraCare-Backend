# Drizzle ORM Migration Plan

## Overview
This document outlines the step-by-step plan to migrate from Supabase client (`getSupabase`/`getSupabaseAdmin`) to Drizzle ORM with zero downtime.

---

## Phase 1: Audit & Infrastructure (Week 1)

### 1.1 Identify All Usage Locations
```
Total: 125+ references found

Controllers (10 files):
- src/controllers/authController.ts: 14 calls
- src/controllers/userController.ts: 4 calls
- src/controllers/patientController.ts: 2 calls
- src/controllers/caseController.ts: 12 calls
- src/controllers/reportController.ts: 18 calls
- src/controllers/organizationController.ts: 14 calls
- src/controllers/referralController.ts: 6 calls
- src/controllers/uploadController.ts: 4 calls
- src/controllers/dashboardController.ts: 2 calls
- src/controllers/logController.ts: 1 call

Middleware (2 files):
- src/middleware/auth.ts: 1 call
- src/middleware/role.ts: 1 call
```

### 1.2 Feature Flag Implementation
```bash
# Environment variables to add to wrangler.toml:
DRIZZLE_ENABLED=false          # Master toggle
DRIZZLE_PARALLEL=false        # Run both queries for comparison
DRIZZLE_LOG_PERFORMANCE=false # Log timing differences
DRIZZLE_CIRCUIT_BREAKER=false  # Auto-fallback on failures
```

### 1.3 Database Connection
- ✅ DATABASE_URL already configured in env.ts
- ✅ Drizzle client initialized in src/db/drizzle.ts
- ✅ Repository layer created in src/db/repository.ts

---

## Phase 2: Feature Flag System (Week 1-2)

### 2.1 Feature Flag Code Location
`src/db/featureFlags.ts` - Already implemented

### 2.2 Enable Parallel Testing
```bash
# In wrangler.toml [vars]:
DRIZZLE_ENABLED=true
DRIZZLE_PARALLEL=true
DRIZZLE_LOG_PERFORMANCE=true
```

---

## Phase 3: Service Migration (Week 2-4)

### 3.1 Migration Order (Critical Path First)

| Order | Service | Files | Risk |
|-------|---------|-------|------|
| 1 | authService | src/services/authService.ts | High |
| 2 | userService | src/services/userService.ts | High |
| 3 | patientService | src/services/patientService.ts | High |
| 4 | caseService | src/services/caseService.ts | Medium |
| 5 | reportService | src/services/reportService.ts | Medium |
| 6 | referralService | src/services/referralService.ts | Low |
| 7 | organizationService | src/services/organizationService.ts | Medium |
| 8 | dashboardService | src/services/dashboardService.ts | Low |
| 9 | uploadService | src/services/uploadService.ts | Low |
| 10 | collectionService | src/services/collectionService.ts | Low |
| 11 | contactService | src/services/contactService.ts | Low |
| 12 | logService | src/services/logService.ts | Low |
| 13 | reportExportService | src/services/reportExportService.ts | Low |

### 3.2 Migration Pattern Per Service
```typescript
// BEFORE: Pure Supabase
export const patientSearchService = async (
  supabase: SupabaseClient,
  ...
): Promise<ServiceResult<any>> => {
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    // use db.query.*
  } else {
    // use supabase.from()
  }
};

// AFTER: Use repository for org filtering
export const patientSearchService = async (
  supabase: SupabaseClient,
  ...
): Promise<ServiceResult<any>> => {
  const env = (supabase as any).env;
  if (isDrizzleEnabled(env)) {
    const db = getDrizzle(env);
    const profileData = await db.query.profiles.findFirst({...});
    const repo = createOrgRepository(profileData.organizationId, db);
    const patients = await repo.query.patients?.findMany({...});
  } else {
    // supabase fallback
  }
};
```

---

## Phase 4: Parallel Testing (Week 3-4)

### 4.1 Run Parallel Queries
```bash
# Enable parallel mode
wrangler secret put DRIZZLE_PARALLEL
# Set to "true"
```

### 4.2 Monitor Performance
- Check Sentry for "parallelQuery" errors
- Review performance logs when `DRIZZLE_LOG_PERFORMANCE=true`

### 4.3 Verification Checklist
- [ ] No data divergence (JSON comparison)
- [ ] Drizzle query time <= Supabase + 100ms
- [ ] No new error patterns in Sentry
- [ ] All unit tests pass

---

## Phase 5: Gradual Rollout (Week 5-6)

### 5.1 Traffic Split
```bash
# Start with 10% Drizzle traffic
# Can be done via Cloudflare Workers split targeting
```

### 5.2 Increase Traffic
| Day | Drizzle % | Notes |
|-----|-----------|-------|
| 1-2 | 10% | Monitor errors closely |
| 3-4 | 25% | Check Sentry |
| 5-6 | 50% | Verify parity |
| 7 | 75% | Final verification |
| 8+ | 100% | Remove fallback |

---

## Phase 6: Full Rollout & Cleanup (Week 7-8)

### 6.1 Disable Supabase Path
```bash
# In wrangler.toml [vars]:
DRIZZLE_ENABLED=true
DRIZZLE_PARALLEL=false
```

### 6.2 Remove Fallback Code
- Remove all `isDrizzleEnabled` conditionals
- Remove Supabase client instantiations from services
- Keep Supabase for:
  - Auth (supabase.auth.signIn)
  - Storage (file uploads/download)

### 6.3 Final Cleanup
- Remove `src/db.ts` or mark as deprecated
- Update README with new patterns
- Archive this migration plan

---

## Rollback Procedures

### Scenario 1: Drizzle Query Fails
```bash
# Emergency rollback:
wrangler secret put DRIZZLE_ENABLED
# Set to "false"
```

### Scenario 2: Performance Degradation
```bash
# Enable circuit breaker:
wrangler secret put DRIZZLE_CIRCUIT_BREAKER
# Set to "true"
```

### Scenario 3: Data Corruption
- Check `select * from cases where organization_id is null` in Supabase dashboard
- If found, run:
  ```sql
  UPDATE cases 
  SET organization_id = (
    SELECT organization_id FROM patients 
    WHERE patients.id = cases.patient_id
  )
  WHERE organization_id IS NULL;
  ```

---

## Monitoring & Alerts

### Key Metrics to Watch
| Metric | Warning Threshold | Critical |
|-------|-------------------|----------|
| Divergence Rate | > 1% | > 5% |
| Query Time Drizzle > Supabase | +100ms | +500ms |
| Error Rate | 2x baseline | 10x baseline |
| Null organization_id | Any | Any |

### Sentry Tags to Monitor
- `parallelQuery.supabase` - Supabase query errors
- `parallelQuery.drizzle` - Drizzle query errors
- `fallbackQuery` - Fallback active

---

## Testing Checklist

### Unit Tests
- [ ] All existing tests pass
- [ ] Add tests for repository.orgFilter
- [ ] Add tests for parallel query wrapper

### Integration Tests
- [ ] Test with mock Supabase + real Drizzle
- [ ] Test circuit breaker logic
- [ ] Test rollback scenarios

### Manual Tests
- [ ] Create patient in Org A, verify Org B cannot see
- [ ] Create case, verify all relationships load
- [ ] Test pagination with 1000+ records

---

## Code Examples

### Pattern 1: Dual Query (Current)
```typescript
export const service = async (supabase, params) => {
  const env = (supabase as any).env;
  
  if (isDrizzleEnabled(env)) {
    // Drizzle path
  } else {
    // Supabase path (fallback)
  }
};
```

### Pattern 2: Parallel Query (Testing)
```typescript
import { runParallel } from "../db/featureFlags";

export const service = async (supabase, params) => {
  const env = (supabase as any).env;
  
  const supabaseQuery = () => supabase.from("patients").select();
  const drizzleQuery = async () => {
    const db = getDrizzle(env);
    return db.query.patients.findMany();
  };
  
  const result = await runParallel(supabaseQuery, drizzleQuery, env);
  return result.supabase.data;
};
```

### Pattern 3: With Repository
```typescript
import { createOrgRepository } from "../db/repository";

export const service = async (supabase, userId, params) => {
  const env = (supabase as any).env;
  const db = getDrizzle(env);
  
  // Get organization from user
  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
    columns: { organizationId: true }
  });
  
  // Use repository for org-filtered queries
  const repo = createOrgRepository(profile.organizationId, db);
  const patients = await repo.query.patients?.findMany();
  
  return patients;
};
```