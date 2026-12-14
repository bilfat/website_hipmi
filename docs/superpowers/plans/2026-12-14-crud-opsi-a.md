# CRUD Opsi A1 (Targeted State Patching & Optimistic UI) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate full 46-query global `await refresh()` reloads after single-item CRUD mutations across all 15 modules by introducing deterministic slice patchers and optimistic rollback helpers in `AppDataProvider`, while tightening bootstrap limits safely.

**Architecture:** `src/lib/client/app-data-patchers.ts` holds pure, framework-agnostic `BootstrapPayload` collection patchers, entity normalizers, and an optimistic execution helper (`runOptimisticPayloadMutation`). `AppDataProvider` (`src/lib/client/app-data.tsx`) exposes `patchPayload`, `refreshMeOnly`, `clearAppDataCaches`, and optimistic mutation wrappers without ever leaking authenticated/draft data into `publicCacheRef`. Backend routes keep backward-compatible response keys while additively returning R2 resolved URLs and business side-effect records (`transaction`, `cadre_registry`, `ticket_type`) as needed.

**Tech Stack:** TypeScript, Next.js App Router, React Context, Supabase, Vitest (`environment: "node"`).

**Spec:** `docs/superpowers/specs/2026-12-14-crud-opsi-a-design.md`

## Global Constraints
- Never replace `await refresh()` with `void refresh()` (fire-and-forget); replace CRUD `await refresh()` with `patchPayload(...)`, `runOptimisticPayloadMutation(...)`, or `refreshMeOnly()` (strictly for auth/role/cabinet switches).
- Never apply optimistic commit to financial disbursements/approvals, ticket payment verification, medpart verification, LPJ/letter approvals, project closure, ticket quota claims, or `is_system_admin`/permission mutations.
- Never modify `ticket_queue_controls`, `ticket_queue_entries`, `TicketWaitingGate`, `POST /api/v1/ticketing/queue`, `POST /api/v1/ticketing/reservations`, `reserve_event_ticket`, or ticket PDF/email delivery (Opsi B).
- `patchPayload` must NEVER copy authenticated/draft records into `publicCacheRef.current`; set `publicCacheRef.current = null` when `touchesPublicSlice: true`.
- Preserve all existing `/api/v1/**` response keys and pass all 25 existing test files (`357` tests).

## Review Focus
1. **Concurrent mutations during an optimistic rollback:** A rollback on error must not clobber an unrelated collection mutated in parallel; reverse/restore only the targeted slice item(s) cleanly.
2. **Public cache leak prevention:** Editing a `draft` project, article, event, or business must set `publicCacheRef.current = null` (or avoid mutating `publicCacheRef`) so private/draft data never enters `publicCacheRef`.
3. **Auth/Cabinet isolation:** Login, logout, email verification, and cabinet archive must wipe `publicCacheRef.current`, reset `sessionKnownRef`/`anonymousRef`, and refresh cleanly.
4. **DB-to-UI shape mismatches:** Raw mutation payloads (e.g., `is_active` vs `active`, `tx_date` vs `date`, `fund_request_items`/`tranches` vs `items`/`tranches`, `poster_key` vs `poster_url`) must normalize cleanly in `app-data-patchers.ts` without losing display fields.
5. **Dual `refresh()` avoidance on `pendaftaran/[id]/bayar` & `organization/events`:** Eliminating `await refresh()` here must keep guest proof upload and organizer payment/scanner flows consistent without breaking atomic ticketing tests.

---

### Task 1: Pure Slice Patchers, Normalizers, Optimistic Helper & `AppDataProvider` Extension

**Files:**
- Create: `src/lib/client/app-data-patchers.ts`
- Modify: `src/lib/client/api.ts:24-26,141-146`
- Modify: `src/lib/client/app-data.tsx:510-753`
- Test: `tests/server/app-data-patchers.test.ts`

**Interfaces:**
- Produces in `src/lib/client/app-data-patchers.ts`:
  - `BootstrapCollectionKey` (union of all array keys in `BootstrapPayload` whose elements carry `id: string` or custom key helpers)
  - `PUBLIC_MIRRORED_SLICES: ReadonlySet<keyof BootstrapPayload>`
  - `upsertEntityInSlice<T extends { id: string }>(list: T[], item: T, position?: "prepend" | "append"): T[]`
  - `patchEntityInSlice<T extends { id: string }>(list: T[], id: string, patch: Partial<T> | ((curr: T) => T)): T[]`
  - `removeEntityFromSlice<T extends { id: string }>(list: T[], id: string): T[]`
  - `normalizeFieldRecord(raw, existing?)`, `normalizeCompartmentRecord(raw)`, `normalizeProjectRecord(raw, existing?)`, `normalizeEventRecord(raw, existing?)`, `normalizeCorrespondenceRecord(raw, existing?)`, `normalizeFundRequestRecord(raw, existing?)`, `normalizeFinanceTxRecord(raw)`
  - `executeOptimisticSliceUpdate<TRes>({ getSnapshot, applyPatch, applyOptimistic, request, applyConfirmed })`
- Produces on `AppDataContextValue` in `src/lib/client/app-data.tsx`:
  - `patchPayload: (updater: (prev: BootstrapPayload) => BootstrapPayload, options?: { touchesPublicSlice?: boolean }) => void`
  - `refreshMeOnly: () => Promise<void>`
  - `clearAppDataCaches: () => void`
- Produces on `ApiFetchInit` in `src/lib/client/api.ts`:
  - `skipGlobalMutationEvent?: boolean`

- [ ] **Step 1: Write failing unit tests in `tests/server/app-data-patchers.test.ts`**
  Cover `upsertEntityInSlice`, `patchEntityInSlice`, `removeEntityFromSlice`, DB-to-UI normalizers (`tx_date` -> `date`, `is_active` -> `active`, `fund_request_items`/`fund_disbursement_tranches`), `executeOptimisticSliceUpdate` success reconciliation, and error rollback restoring ONLY the affected slice without clobbering concurrent mutations on another slice!
- [ ] **Step 2: Run `npx vitest run tests/server/app-data-patchers.test.ts` and verify FAIL**
- [ ] **Step 3: Implement `src/lib/client/app-data-patchers.ts`, extend `ApiFetchInit` in `src/lib/client/api.ts`, and add `patchPayload`, `refreshMeOnly`, `clearAppDataCaches` in `src/lib/client/app-data.tsx`**
- [ ] **Step 4: Run `npx vitest run tests/server/app-data-patchers.test.ts` and verify PASS**

---

### Task 2: Additive Server Mutation Payload Enrichments

**Files:**
- Audit & modify only where missing complete UI records or secondary business records:
  - `src/app/api/v1/finance/fund-requests/[id]/route.ts` (ensure `disburse_tranche` returns `transaction` when created, and `request` carries mapped `items`/`tranches`)
  - `src/app/api/v1/cadres/[id]/verify/route.ts` & `src/app/api/v1/cadres/[id]/reject/route.ts` (return updated `cadre_registry` record if matched)
  - `src/app/api/v1/events/[id]/payments/[resId]/verify/route.ts` (return updated `ticket_type` quota row additively)
  - `src/app/api/v1/events/[id]/route.ts`, `src/app/api/v1/cms/articles/**`, `src/app/api/v1/cms/achievements/**`, `src/app/api/v1/businesses/**` (include resolved `*_url` additively alongside `*_key` when uploaded/updated)
  - Any `DELETE` route missing `{ id, deleted: true }`

- [ ] **Step 1: Inspect candidate mutation routes in `src/app/api/v1/**`**
- [ ] **Step 2: Apply additive return fields (`*_url`, secondary `transaction`/`ticket_type`/`cadre_registry`, `{ deleted: true, id }`)**
- [ ] **Step 3: Run full `npx vitest run` to confirm all 357+ tests pass**

---

### Task 3: Wave 1 — Project 360, Admin Structure & Shell Navigation Pilot

**Files:**
- `src/app/workspace/projects/[projectId]/page.tsx` (8 calls)
- `src/app/workspace/projects/[projectId]/progress/page.tsx` (optimistic tasks create/move/delete)
- `src/app/workspace/projects/[projectId]/team/page.tsx`
- `src/app/workspace/projects/[projectId]/closure/page.tsx`
- `src/app/admin/cabinets/[cabinetId]/structure/page.tsx` (9 calls: fields, compartments, positions, placements -> targeted patch + `refreshMeOnly()` on self-assignment)
- `src/components/layout/dashboard-topbar.tsx` & `src/components/layout/public-navbar.tsx`

- [ ] **Step 1: Replace `await refresh()` in Project 360 & subpages with optimistic tasks + targeted patches (`projects`, `projectRoster`, `projectManagers`, `correspondenceRequests`, `fundRequests`, `lpjReports`)**
- [ ] **Step 2: Replace 9 `await refresh()` calls in `structure/page.tsx` with slice patches (`fields`, `compartments`, `masterPositions`, `cabinetAssignments`) + `refreshMeOnly()` only when assigning/ending roles that affect active permissions**
- [ ] **Step 3: Update `dashboard-topbar.tsx` & `public-navbar.tsx` (`clearAppDataCaches` on logout/auth switch)**
- [ ] **Step 4: Run `npx vitest run` & TypeScript check**

---

### Task 4: Wave 2 — Admin, Workspaces, Correspondence, Finance, Documents, LPJ

**Files:**
- `src/app/admin/cabinets/**` (`page.tsx`, `form/page.tsx`, `[cabinetId]/users/**`, `permissions/page.tsx`, `modules/page.tsx`, `units/[unitId]/page.tsx`, `archive/page.tsx`)
- `src/app/workspace/[workspaceId]/**` (`page.tsx`, `projects/form/page.tsx`, `information/page.tsx`, `pleno/page.tsx`, `calendar/page.tsx`)
- `src/app/organization/correspondence/**` + `src/components/organization/letter-modals.tsx`
- `src/app/organization/finance/**` + `src/components/organization/finance-modals.tsx`
- `src/app/organization/documents/**` & `src/app/organization/lpj/**`
- `src/components/shared/cadre-registry-workspace.tsx` (check if any global `refresh()` exists)

- [ ] **Step 1: Migrate Admin & Workspace pages to `patchPayload` / `refreshMeOnly` (keeping `refresh()` only on cabinet archive cascade / full auth switch)**
- [ ] **Step 2: Migrate Correspondence (`letter-modals.tsx`, `correspondence/**`) & Documents & LPJ to Server-Confirmed Targeted Patches**
- [ ] **Step 3: Migrate Finance (`finance-modals.tsx`, `requests/**`, `transactions/**`, `disbursements/page.tsx`) to Server-Confirmed multi-slice patch (`fundRequests` + `transactions`)**

---

### Task 5: Wave 3 — Events, Directory, CMS, Calendar & Personal / Auth

**Files:**
- `src/app/organization/events/**` & `src/app/pendaftaran/[id]/bayar/page.tsx` (without modifying Opsi B reservation/queue RPCs)
- `src/app/organization/directory/**` (`businesses`, `cadres`, `companies`, `partnership-history`)
- `src/app/organization/cms/**`, `src/app/kotak-suara/page.tsx`, `src/app/aktivitas/media-partner/**`
- `src/app/calendar/**`, `src/app/organization/calendar/page.tsx`
- `src/app/personal/**` (`profil`, `keanggotaan`, `keamanan`), `src/components/personal/business-form-modal.tsx`, `src/app/notifications/page.tsx`, `src/app/(auth)/**`

- [ ] **Step 1: Migrate Events, Ticket Types, Payments Verify, Scanner Check-in, & `pendaftaran/[id]/bayar`**
- [ ] **Step 2: Migrate Directory (`businesses`, `cadres`, `companies`) & CMS (`articles`, `achievements`, `medpart`, `media`, `homepage`, `feedback`, `kotak-suara`)**
- [ ] **Step 3: Migrate Calendar, Notifications (`markNotificationsRead` + `notifications/page.tsx`), Personal, & Auth (`masuk`, `daftar`, `verifikasi-email/konfirmasi`)**

---

### Task 6: Wave 4 — Bootstrap Limits, Parallel Logging & Full Verification

**Files:**
- `src/lib/server/bootstrap.ts:1593-1615`
- Hot mutation routes calling both `recordAuditLog` & `recordActivityLog`

- [ ] **Step 1: Tighten `.limit(100)` on `notifications`, `activity_logs`, and `audit_logs` in `buildAuthenticatedBootstrapPayload` (`src/lib/server/bootstrap.ts`)**
- [ ] **Step 2: Parallelize `Promise.all([recordAuditLog(...), recordActivityLog(...)])` in top hot mutation routes without losing `recordAuditLog` strict error handling**
- [ ] **Step 3: Run `Select-String` audit across `src/` verifying zero single-item CRUD `refresh()` calls remain**
- [ ] **Step 4: Run `npx vitest run` (all unit/integration tests pass) & `npm run build` (0 TS/bundle errors)**
