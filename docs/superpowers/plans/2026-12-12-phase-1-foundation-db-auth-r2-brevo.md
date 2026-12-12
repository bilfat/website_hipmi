# Phase 1: Foundation (Supabase DB, Auth/Proxy, Policy Guard, Cloudflare R2 & Brevo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify the production backend foundation for HIPMI CENTRAL — all 48 Supabase PostgreSQL tables, canonical enums, Row-Level Security policies, 5 atomic RPC functions, seed data, Next.js 16 `proxy.ts` Supabase SSR session management, pure All-in-One server policy guard, Cloudflare R2 2-bucket presigned storage service, and Brevo transactional email client.

**Architecture:** Modular server layer under `src/lib/server/` paired with SQL migrations in `supabase/migrations/`. Every privileged API route will validate the Supabase HTTP-only cookie session, resolve active permissions from `profiles` + `cabinet_assignments` + `project_managers` + `cabinet_service_assignments` + `cabinet_policies`, and enforce PostgreSQL RLS + atomic RPCs as defense-in-depth.

**Tech Stack:** Next.js 16.4.6 (App Router + `src/proxy.ts`), TypeScript 5.7, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Cloudflare R2 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`), Brevo Transactional Email API (`fetch`), Zod (`zod`), Vitest (`vitest`).

**Spec:** `docs/superpowers/specs/2026-12-12-audit-fitur-data-erd-storage.md`

---

## Multi-Phase Backend Roadmap (Scope Split)

This spec spans 5 sequential, independently testable plans so each phase produces working software cleanly:

1. **Plan 1 (This Plan) — Foundation:** Dependencies, Vitest, `.env.example`, Supabase SQL migrations (all 48 tables, enums, constraints, RLS, 5 atomic RPCs, initial academic/cabinet seed), Supabase SSR client & `src/proxy.ts`, Server Policy Guard (`resolveServerPermissions`), Cloudflare R2 2-bucket service + `/api/v1/storage/*`, Brevo email client, and `/api/v1/health`.
2. **Plan 2 — Auth, Personal, Cadre NIM Matching & Admin Panel:** `/api/v1/auth/*`, `/api/v1/me/*`, `/api/v1/cabinets/*` (including `cabinet_leadership_profiles` Ketum & Waketum), `/api/v1/assignments/*` (tiered Admin vs Kakom), `/api/v1/admin/*`, `/api/v1/cadres/*` + frontend wiring for Auth, Personal & Admin.
3. **Plan 3 — Workspace, Project 360, Pleno & Calendar:** `/api/v1/projects/*` (closure RPC, managers, roster, narrative progress, task board), `/api/v1/pleno-notes`, `/api/v1/calendar` + frontend wiring.
4. **Plan 4 — Core Operational Modules:** `/api/v1/correspondence/*` (internal/external + Google Docs link + dynamic checklist, NO letter numbering), `/api/v1/finance/*` (RAB, tranches, Bendum `settled`, 2-step `Setoran Internal` confirmation), `/api/v1/documents/*`, `/api/v1/lpj/*` + frontend wiring.
5. **Plan 5 — Public Portal, Ticketing 180s, Brevo OTP, Check-in, 7 Special Services & Shared Hub:** `/api/v1/public/*`, `/api/v1/events/*`, `/api/v1/ticketing/*`, `/api/v1/businesses/*`, `/api/v1/companies/*`, `/api/v1/cms/*`, `/api/v1/medpart/*`, `/api/v1/feedback/*`, `/api/v1/shared/*` + full cutover off `localStorage` mock store.

---

## Global Constraints

- Next.js 16.4.6 conventions: use `src/proxy.ts` exporting `proxy(request: NextRequest)` (NOT deprecated `middleware.ts`); always `await cookies()` and `await params` in Route Handlers.
- Canonical English `snake_case` enums only (`revision_needed`, `partially_disbursed`, `sold_out`, `post_event`, `in_review`, `paid`, `FeedbackStatus`: `submitted | under_review | routed_to_unit | in_progress | closed`).
- Correspondence has **NO** letter number columns, sequence, or numbering endpoint in DB or API (`correspondence_requests` uses `destination_scope: internal | external`, `destination_target`, `event_name`, `document_external_url`, dynamic `correspondence_checklists`).
- Pure All-in-One permissions for the 7 Special Services (`cadres`, `achievements`, `medpart`, `articles`, `feedback`, `businesses`, `companies`) determined strictly by active `cabinet_assignments` compartment ownership in `cabinet_service_assignments`; only 2 explicit system configs (`profiles.is_system_admin` and `cabinet_policies.lpj_reviewer_scope`).
- Segregation of Duties: `is_system_admin` never gains operational approvals (letters/funds/LPJ/managers) or reads private `feedback_submissions` / `company_partners.pic_private_*`; Bendum is strictly Read-Only on LPJ approval and ticket payment verification; Bendum and Sekum are mutually exclusive in the same cabinet; self-approval is forbidden.
- Cloudflare R2 uses strictly 2 buckets: `hipmi-public-media` (public CDN) and `hipmi-private-vault` (private presigned URLs only, zero public access).
- Brevo sends public ticket OTPs and e-ticket emails; Supabase Auth handles account auth, session cookies, and native TOTP MFA; registration accepts any valid email domain.
- Never commit `.env.local` or secrets; always run tests and `tsc --noEmit` before claiming completion.

## Review Focus

1. **Private R2 path traversal / cross-tenant download:** Calling `GET /api/v1/storage/presign-download?key=../...` or requesting another project's private `finance/` proof must be rejected (`400`/`403`) before signing any URL.
2. **Oversized or wrong-MIME R2 upload request:** Calling `POST /api/v1/storage/presign-upload` with `application/x-msdownload`, `image/svg+xml` on user uploads, or size > category limit must fail with `400` before generating a presigned PUT URL.
3. **Self-approval & Bendum/Sekum conflict in Policy Guard:** `assertCanReviewLetter`, `assertCanApproveFund`, and `assertCanReviewLpj` must deny `403` when `actorId === submitterId` or when `isSystemAdmin` lacks the structural role or when `isBendum` attempts LPJ approval.
4. **Suspended / unverified account session:** A valid Supabase Auth cookie belonging to a `profiles.account_status = 'suspended'` or `'inactive'` user must resolve `canAccessPersonal = false` and return `403` from protected API helpers.
5. **Missing environment variable fail-fast:** Missing `R2_*`, `BREVO_API_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` must throw a typed descriptive configuration error at invocation time rather than silently signing invalid URLs or crashing Next.js static build at module import time.

---

## File Structure (Plan 1)

- Create: `vitest.config.ts` — Vitest configuration with `@/*` path alias matching `tsconfig.json`.
- Create: `.env.example` — Template documenting all required Supabase, Cloudflare R2, Brevo, and App URL env vars.
- Create: `supabase/migrations/202612120001_enums_and_core_tables.sql` — All canonical PostgreSQL enums + Grup A–F tables (48 tables), constraints, indexes, and `auth.users` signup trigger.
- Create: `supabase/migrations/202612120002_rls_policies.sql` — SQL helper functions (`is_system_admin`, `active_cabinet_id`, `has_active_role`, `owns_special_service`, `manages_project`) + RLS enablement & policies across all 48 tables.
- Create: `supabase/migrations/202612120003_atomic_rpcs.sql` — Atomic PostgreSQL functions: `reserve_event_ticket`, `expire_stale_reservations`, `disburse_fund_tranche`, `archive_project_if_ready`, `archive_cabinet_cascade`.
- Create: `supabase/seed.sql` — Initial seed for 7 Telkom University faculties, study programs, Kabinet ARTHAKARSA 2026/2027, 4 fields, 8 compartments, 8 master positions, 7 special service defaults, `cabinet_policies`, `cabinet_leadership_profiles` (Ketum & Waketum), and `cms_site_settings`.
- Create: `src/lib/server/env.ts` — Lazy Zod-validated environment accessors (`getSupabasePublicEnv`, `getSupabaseServiceEnv`, `getR2Env`, `getBrevoEnv`).
- Create: `src/lib/server/supabase.ts` — Supabase SSR server client (`createSupabaseServerClient`), admin service-role client (`createSupabaseAdminClient`), and browser client (`createSupabaseBrowserClient`).
- Create: `src/proxy.ts` — Next.js 16 proxy refreshing Supabase Auth cookies and protecting `/personal`, `/organization`, `/workspace`, `/admin` routes.
- Create: `src/lib/server/permissions.ts` — Pure server-side permission resolver (`resolveServerPermissions`, `computeServerPermissions`) and SoD assertion guards (`assertActiveAccount`, `assertNotSelfApproval`, `assertCanReviewLetter`, `assertCanApproveFund`, `assertCanReviewLpj`, `assertCanAssignStructuralRole`).
- Create: `src/lib/server/http.ts` — Standardized API response & error envelope (`apiOk`, `apiError`, `requireAuth`, `ApiError`).
- Create: `src/lib/server/r2.ts` — Cloudflare R2 S3 client, upload policy registry (public vs private bucket routing, MIME/size validation, path sanitizer), `createPresignedUpload`, `createPresignedDownload`.
- Create: `src/lib/server/brevo.ts` — Brevo transactional email client (`sendBrevoEmail`, `sendTicketOtpEmail`, `sendIssuedTicketEmail`, `maskEmail`).
- Create: `src/app/api/v1/health/route.ts` — `GET /api/v1/health` checking app & Supabase connectivity.
- Create: `src/app/api/v1/storage/presign-upload/route.ts` — `POST /api/v1/storage/presign-upload`.
- Create: `src/app/api/v1/storage/presign-download/route.ts` — `GET /api/v1/storage/presign-download`.
- Create: `tests/server/*.test.ts` — Unit & contract tests for env, permissions/SoD, R2 policy & path traversal, Brevo email client, SQL schema/RPC integrity, and storage routes.
- Modify: `package.json` — Add runtime deps (`@supabase/supabase-js`, `@supabase/ssr`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `zod`) and dev deps (`vitest`, `tsx`), plus `"test": "vitest run"` script.

---

### Task 1: Project Dependencies, Vitest Setup & Environment Validation

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `.env.example`
- Create: `src/lib/server/env.ts`
- Test: `tests/server/env.test.ts`

**Interfaces:**
- Produces:
  - `getSupabasePublicEnv(): { url: string; anonKey: string }` (safe for browser/SSR without requiring service-role secret)
  - `getSupabaseServiceEnv(): { url: string; serviceRoleKey: string }` (server-only admin client)
  - `getR2Env(): { accountId: string; accessKeyId: string; secretAccessKey: string; publicBucket: string; privateBucket: string; publicBaseUrl: string }`
  - `getBrevoEnv(): { apiKey: string; senderEmail: string; senderName: string }`
  - `ConfigError` class extending `Error`

- [ ] **Step 1: Install backend dependencies and Vitest**

Run (PowerShell): `npm install @supabase/supabase-js @supabase/ssr @aws-sdk/client-s3 @aws-sdk/s3-request-presigner zod; if ($LASTEXITCODE -eq 0) { npm install -D vitest tsx }`
Expected: packages added to `package.json` with exit code 0.

- [ ] **Step 2: Add `"test": "vitest run"` script to `package.json`, create `vitest.config.ts` with `@/* -> ./src/*` alias, and create `.env.example` matching Spec Bagian 5**

- [ ] **Step 3: Write the failing test in `tests/server/env.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  getSupabasePublicEnv,
  getSupabaseServiceEnv,
  getR2Env,
  getBrevoEnv,
  ConfigError,
} from "@/lib/server/env";

describe("server env validation", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => { process.env = { ...originalEnv }; });
  afterEach(() => { process.env = originalEnv; });

  it("allows getSupabasePublicEnv without SUPABASE_SERVICE_ROLE_KEY", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(getSupabasePublicEnv()).toEqual({
      url: "https://demo.supabase.co",
      anonKey: "anon-key",
    });
  });

  it("throws ConfigError when SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => getSupabaseServiceEnv()).toThrow(ConfigError);
  });

  it("throws ConfigError when R2_PRIVATE_BUCKET is missing", () => {
    delete process.env.R2_PRIVATE_BUCKET;
    expect(() => getR2Env()).toThrow(ConfigError);
  });

  it("parses valid Brevo env vars", () => {
    process.env.BREVO_API_KEY = "xkeysib-test";
    process.env.BREVO_SENDER_EMAIL = "noreply@hipmi.test";
    process.env.BREVO_SENDER_NAME = "HIPMI PT";
    expect(getBrevoEnv()).toEqual({
      apiKey: "xkeysib-test",
      senderEmail: "noreply@hipmi.test",
      senderName: "HIPMI PT",
    });
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/server/env.test.ts`
Expected: FAIL because `@/lib/server/env` does not exist yet.

- [ ] **Step 5: Implement lazy Zod-validated env accessors in `src/lib/server/env.ts`**

Validate lazily inside each getter (never at module top-level import so `next build` works without runtime secrets), stripping trailing slashes from `NEXT_PUBLIC_R2_PUBLIC_URL` and throwing `ConfigError` listing missing variable names.

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run tests/server/env.test.ts`
Expected: PASS (4/4).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json vitest.config.ts .env.example src/lib/server/env.ts tests/server/env.test.ts
git commit -m "chore: setup backend dependencies, vitest, and lazy env validation"
```

---

### Task 2: Supabase PostgreSQL Schema Migration (48 Tables, Canonical Enums & Constraints)

**Files:**
- Create: `supabase/migrations/202612120001_enums_and_core_tables.sql`
- Test: `tests/server/sql-migrations.test.ts`

**Interfaces:**
- Produces: Complete PostgreSQL schema in `public` matching Spec Bagian 3.1 & 3.3 (all 48 tables, canonical enums, partial unique indexes, DB-level check constraints, `handle_new_auth_user()` trigger syncing `auth.users -> public.profiles` + auto-matching `cadre_registry`).

- [ ] **Step 1: Write the failing structural migration test in `tests/server/sql-migrations.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const schemaSql = () =>
  fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/202612120001_enums_and_core_tables.sql"),
    "utf8"
  );

describe("0001 schema migration invariants", () => {
  const requiredTables = [
    "faculties", "study_programs", "profiles", "cadre_registry",
    "cabinets", "cabinet_leadership_profiles", "fields", "compartments",
    "master_positions", "cabinet_assignments", "cabinet_service_assignments", "cabinet_policies",
    "projects", "project_managers", "project_roster", "project_progress_notes", "project_tasks", "pleno_notes",
    "calendar_events", "events", "event_ticket_types", "ticket_reservations", "issued_tickets", "ticket_delivery_logs", "public_ticket_otps",
    "correspondence_requests", "correspondence_checklists",
    "fund_requests", "fund_request_items", "fund_disbursement_tranches", "finance_transactions",
    "documents", "document_versions", "lpj_reports",
    "cadre_businesses", "company_partners", "partnership_histories", "articles",
    "achievements", "achievement_cadres", "medpart_packages", "medpart_submissions",
    "feedback_submissions", "cms_site_settings", "media_assets",
    "notifications", "activity_logs", "audit_logs",
  ];

  it("creates all canonical tables", () => {
    const sql = schemaSql();
    for (const tbl of requiredTables) {
      expect(sql).toMatch(new RegExp(`CREATE TABLE\\s+(?:IF NOT EXISTS\\s+)?public\\.${tbl}\\b`, "i"));
    }
  });

  it("enforces correspondence without letter numbering and with internal/external scope", () => {
    const sql = schemaSql();
    expect(sql).not.toMatch(/generated_letter_number|letter_sequence_no|letter_number_format/i);
    expect(sql).toMatch(/correspondence_scope_enum/i);
    expect(sql).toMatch(/destination_scope/i);
    expect(sql).toMatch(/destination_target/i);
    expect(sql).toMatch(/event_name/i);
  });

  it("enforces single active cabinet, 1 active ticket per NIM per event, Ketum/Waketum unique, and 2-step deposit status", () => {
    const sql = schemaSql();
    expect(sql).toMatch(/WHERE\s+status\s*=\s*'active'/i);
    expect(sql).toMatch(/UNIQUE\s*\(\s*cabinet_id\s*,\s*leader_role\s*\)/i);
    expect(sql).toMatch(/pending_confirmation/i);
    expect(sql).toMatch(/quota_reserved\s*\+\s*quota_sold\s*<=\s*quota_total/i);
    expect(sql).toMatch(/logo_key\s+IS\s+NULL/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/server/sql-migrations.test.ts`
Expected: FAIL (`ENOENT` on migration file).

- [ ] **Step 3: Write `supabase/migrations/202612120001_enums_and_core_tables.sql`**

Include:
1. `CREATE EXTENSION IF NOT EXISTS pgcrypto;`
2. All canonical `CREATE TYPE public.*_enum AS ENUM (...)` from Spec Bagian 3.1 (including `correspondence_scope_enum ('internal', 'external')` and `finance_tx_status_enum ('draft', 'pending_confirmation', 'posted', 'rejected')`, NO `issued` in `correspondence_status_enum`).
3. All tables in FK-safe dependency order (Grup A -> B -> C -> D -> E -> F) with exact constraints from Spec Bagian 3.3 (`UNIQUE(cabinet_id, leader_role)` on `cabinet_leadership_profiles`, partial unique single active cabinet, partial unique 1 active ticket per NIM per event, `quota_reserved + quota_sold <= quota_total`, mandatory `logo_key` before `ongoing`/`published`, `NOT (publication_status = 'published' AND review_status <> 'approved')`, `events.has_certificate boolean default true`, `public_ticket_otps.target_email`, `finance_transactions` with `event_id`, `medpart_submission_id`, `confirmed_by`, `confirmed_at`, `rejection_reason`).
4. Trigger `public.handle_new_auth_user()` on `auth.users` inserting into `public.profiles` and setting `cadre_status = 'pending_verification'` if `lower(nim)` matches `public.cadre_registry`.
5. `set_updated_at()` trigger helper attached to mutable tables.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/server/sql-migrations.test.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/202612120001_enums_and_core_tables.sql tests/server/sql-migrations.test.ts
git commit -m "feat(db): add canonical Supabase PostgreSQL schema migration for all 48 tables"
```

---

### Task 3: Row-Level Security (RLS) Policies, Atomic RPCs & Initial Seed SQL

**Files:**
- Create: `supabase/migrations/202612120002_rls_policies.sql`
- Create: `supabase/migrations/202612120003_atomic_rpcs.sql`
- Create: `supabase/seed.sql`
- Modify: `tests/server/sql-migrations.test.ts`

**Interfaces:**
- Produces SQL Helper Functions (in `0002_rls_policies.sql`):
  - `public.active_cabinet_id() RETURNS uuid`
  - `public.is_system_admin() RETURNS boolean`
  - `public.has_active_role(roles public.base_role_enum[]) RETURNS boolean`
  - `public.owns_special_service(svc public.special_service_key_enum) RETURNS boolean`
  - `public.manages_project(p_project_id uuid) RETURNS boolean`
- Produces Atomic RPCs (in `0003_atomic_rpcs.sql`):
  - `public.reserve_event_ticket(...) RETURNS jsonb` (handles free instant-issue & paid 180s lock atomically with `FOR UPDATE`)
  - `public.expire_stale_reservations() RETURNS integer`
  - `public.disburse_fund_tranche(p_fund_request_id uuid, p_tranche_number int, p_proof_key text, p_proof_file_name text, p_actor_id uuid) RETURNS uuid` (updates tranche + auto-posts `finance_transactions` atomically)
  - `public.archive_project_if_ready(p_project_id uuid, p_actor_id uuid) RETURNS jsonb` (validates Kakom ownership, 3 hard blockers or `cancelled` bypass, auto-cancels draft letters/RAB, ends active managers, sets `archived`)
  - `public.archive_cabinet_cascade(p_cabinet_id uuid, p_actor_id uuid) RETURNS jsonb` (locks cabinet `archived` + marks all active `cabinet_assignments` as `ended`)

- [ ] **Step 1: Extend `tests/server/sql-migrations.test.ts` with failing tests for RLS coverage, SoD privacy locks, atomic RPCs, and seed content**

Add assertions verifying:
- Every table has `ENABLE ROW LEVEL SECURITY`.
- `feedback_submissions` has NO public `SELECT` policy and does NOT grant `SELECT` via `is_system_admin()`.
- `audit_logs` has NO `UPDATE` or `DELETE` policy (append-only).
- All 5 RPC functions exist in `0003_atomic_rpcs.sql` and NO `issue_correspondence_number` RPC exists.
- `supabase/seed.sql` seeds 7 faculties, Kabinet ARTHAKARSA 2026/2027, 4 fields, 8 compartments, 8 master positions, 7 service assignments, `cabinet_leadership_profiles` (`ketum` & `waketum`), and `cms_site_settings` (`homepage`, `about_history`, `kader_stages`, `benefits`).

- [ ] **Step 2: Run test to verify new assertions fail**

Run: `npx vitest run tests/server/sql-migrations.test.ts`
Expected: FAIL (`ENOENT` for `0002`, `0003`, and `seed.sql`).

- [ ] **Step 3: Write `supabase/migrations/202612120002_rls_policies.sql`**

Implement `SECURITY DEFINER` helper functions (`SET search_path = public`), enable RLS on every table, and create least-privilege policies obeying Segregation of Duties (public read only on `published`/`public` rows; `feedback_submissions` INSERT-only for anon and SELECT/UPDATE strictly for `owns_special_service('feedback')`, `has_active_role(ARRAY['ketum','waketum','sekjen','sekum'])`; `audit_logs` SELECT-only for `is_system_admin()` with append-only service inserts).

- [ ] **Step 4: Write `supabase/migrations/202612120003_atomic_rpcs.sql`**

Implement the 5 atomic PostgreSQL RPC functions using row-level locks (`SELECT ... FOR UPDATE`) and explicit domain invariant checks.

- [ ] **Step 5: Write `supabase/seed.sql`**

Seed idempotently (`ON CONFLICT DO NOTHING`) for Telkom University faculties & study programs, active Kabinet ARTHAKARSA 2026/2027, 4 Bidang, 8 Kompartemen, 8 Master Positions, default 7 Special Service assignments, `cabinet_policies`, `cabinet_leadership_profiles` (Ketum & Waketum), and `cms_site_settings`.

- [ ] **Step 6: Run test to verify all SQL migration tests pass**

Run: `npx vitest run tests/server/sql-migrations.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/202612120002_rls_policies.sql supabase/migrations/202612120003_atomic_rpcs.sql supabase/seed.sql tests/server/sql-migrations.test.ts
git commit -m "feat(db): add RLS policies, atomic RPC functions, and initial seed SQL"
```

---

### Task 4: Supabase SSR Clients & Next.js 16 `src/proxy.ts` Session Proxy

**Files:**
- Create: `src/lib/server/supabase.ts`
- Create: `src/proxy.ts`
- Test: `tests/server/proxy.test.ts`

**Interfaces:**
- Consumes: `getSupabasePublicEnv`, `getSupabaseServiceEnv` from `src/lib/server/env.ts`
- Produces:
  - `createSupabaseServerClient(): Promise<SupabaseClient>` (uses `await cookies()` + `@supabase/ssr` + `getSupabasePublicEnv`)
  - `createSupabaseAdminClient(): SupabaseClient` (service-role client with `persistSession: false` using `getSupabaseServiceEnv`)
  - `createSupabaseBrowserClient(): SupabaseClient` (uses `getSupabasePublicEnv`)
  - `isProtectedPath(pathname: string): boolean`
  - `export async function proxy(request: NextRequest)` & `export const config`

- [ ] **Step 1: Write the failing test in `tests/server/proxy.test.ts`**

Test `isProtectedPath` returns `true` for `/personal/dashboard`, `/organization/correspondence`, `/workspace/comp-1`, `/admin/cabinets`, and `false` for `/`, `/tentang-kami`, `/aktivitas/agenda`, `/masuk`, `/daftar`, `/api/v1/public/homepage`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/server/proxy.test.ts`
Expected: FAIL (`src/proxy.ts` not found).

- [ ] **Step 3: Implement `src/lib/server/supabase.ts` and `src/proxy.ts`**

Use `@supabase/ssr` (`createServerClient` / `createBrowserClient`), Next.js 16 `await cookies()`, and `export async function proxy(request: NextRequest)` refreshing session cookies and redirecting unauthenticated requests on protected routes to `/masuk?next=<pathname>` (while letting `/api/v1/*` handle its own `401` JSON responses).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/server/proxy.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/supabase.ts src/proxy.ts tests/server/proxy.test.ts
git commit -m "feat(auth): add Supabase SSR clients and Next.js 16 session proxy"
```

---

### Task 5: Server Policy Guard & Segregation-of-Duties Engine (`src/lib/server/permissions.ts`)

**Files:**
- Create: `src/lib/server/permissions.ts`
- Create: `src/lib/server/http.ts`
- Test: `tests/server/permissions.test.ts`

**Interfaces:**
- Consumes: `createSupabaseServerClient`, `createSupabaseAdminClient` from `src/lib/server/supabase.ts`
- Produces:
  - `ServerPermissions` type (mirrors pure All-in-One model: `userId`, `accountStatus`, `cadreStatus`, `isSystemAdmin`, `activeCabinetId`, `activeAssignments`, `managedFieldId`, `managedCompartmentIds`, `managedProjectIds`, `assignedSpecialServices`, `lpjReviewerScope`, all `can*` flags)
  - `computeServerPermissions(input: PermissionContextInput): ServerPermissions` (pure deterministic function for fast unit testing)
  - `resolveServerPermissions(userId: string): Promise<ServerPermissions>` (loads context from Supabase)
  - `assertActiveAccount(perms: ServerPermissions): void`
  - `assertNotSelfApproval(actorId: string, submitterId: string, resourceLabel: string): void`
  - `assertCanReviewLetter(perms: ServerPermissions, submitterId: string): void`
  - `assertCanApproveFund(perms: ServerPermissions, submitterId: string): void`
  - `assertCanReviewLpj(perms: ServerPermissions, submitterId: string): void`
  - `assertCanAssignStructuralRole(actorPerms: ServerPermissions, targetRole: BaseRole, targetCompartmentId?: string | null, existingActiveRoles?: BaseRole[]): void`
  - `ApiError`, `apiOk(data, status?)`, `apiError(err)`, `requireAuth(request?)`

- [ ] **Step 1: Write comprehensive failing tests in `tests/server/permissions.test.ts`**

Cover all Review Focus cases:
1. Suspended / inactive user -> `canAccessPersonal === false`, `assertActiveAccount` throws `ApiError(403)`.
2. Pure All-in-One 7 Special Services -> Staff in compartment owning `medpart` gets `canReviewMedpart === true` and `canPublishMedpart === true`; Staff in another compartment gets `false`.
3. `isSystemAdmin === true` without structural role -> `canAccessAdmin === true`, `canReviewLetter === false`, `canApproveFundRequest === false`, `canReviewLPJ === false`, `canManageFeedback === false`, `canManagePartnerships === false`; `assertCanReviewLetter` & `assertCanApproveFund` throw `ApiError(403)`.
4. `assertCanReviewLetter`, `assertCanApproveFund`, and `assertCanReviewLpj` deny self-approval (`actorId === submitterId` -> `403`); `assertCanReviewLpj` denies Bendum (`403`) and respects `lpj_reviewer_scope` (`top_management | sekum | both`).
5. `assertCanAssignStructuralRole`: Admin can assign `ketum..kakom` but NOT `staff` (`403`); Kakom can assign `staff` ONLY in their own compartment (`403` for other compartment); assigning `sekum` to an active `bendum` (or vice versa) throws `ApiError(409)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/server/permissions.test.ts`
Expected: FAIL (`src/lib/server/permissions.ts` not found).

- [ ] **Step 3: Implement `src/lib/server/http.ts` and `src/lib/server/permissions.ts`**

Keep `computeServerPermissions` 100% pure (zero I/O) and wrap it in `resolveServerPermissions(userId)` which queries `profiles`, active `cabinets`, active `cabinet_assignments`, active `project_managers`, `cabinet_service_assignments`, and `cabinet_policies` in parallel via `Promise.all`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/server/permissions.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/http.ts src/lib/server/permissions.ts tests/server/permissions.test.ts
git commit -m "feat(auth): add server permission resolver, SoD guards, and API response helpers"
```

---

### Task 6: Cloudflare R2 2-Bucket Service & Presigned Storage Routes

**Files:**
- Create: `src/lib/server/r2.ts`
- Create: `src/app/api/v1/storage/presign-upload/route.ts`
- Create: `src/app/api/v1/storage/presign-download/route.ts`
- Test: `tests/server/r2.test.ts`

**Interfaces:**
- Consumes: `getR2Env` (`env.ts`), `requireAuth`, `ApiError`, `apiOk`, `apiError` (`http.ts`), `ServerPermissions` (`permissions.ts`)
- Produces:
  - `UploadCategory` union (`"avatar" | "cabinet_branding" | "project_logo" | "event_poster" | "event_qris" | "article_cover" | "cms_media" | "medpart_qris" | "business_image" | "achievement_doc" | "ticket_payment_proof" | "medpart_submission" | "correspondence_file" | "finance_proposal" | "finance_disbursement_proof" | "finance_tx_proof" | "document_file" | "lpj_attachment"`)
  - `UPLOAD_POLICIES: Record<UploadCategory, UploadPolicy>` (maps each category to `"public" | "private"` bucket, prefix, allowed MIME types, max bytes)
  - `validateAndBuildObjectKey(input: { category: UploadCategory; entityId: string; mimeType: string; sizeBytes: number; fileName: string }): { bucketType: "public" | "private"; objectKey: string }`
  - `sanitizePrivateObjectKey(key: string): string` (blocks `..`, leading `/`, backslashes, null bytes)
  - `canAccessPrivateObjectKey(perms: ServerPermissions, objectKey: string): boolean` (enforces prefix/entity ownership — e.g. `finance/<projectId>/...` requires Bendum/Top Management or active manager/Kakom of `<projectId>`, `medpart/...` requires `canReviewMedpart`, `tickets/...` requires event organizer/panitia)
  - `createPresignedUploadUrl(params): Promise<{ uploadUrl: string; objectKey: string; bucketType: "public" | "private"; publicUrl: string | null; expiresInSec: number }>`
  - `createPresignedDownloadUrl(objectKey: string, expiresInSec?: number): Promise<{ downloadUrl: string; expiresInSec: number }>`
  - Route `POST /api/v1/storage/presign-upload`
  - Route `GET /api/v1/storage/presign-download?key=...`

- [ ] **Step 1: Write failing tests in `tests/server/r2.test.ts`**

Cover Review Focus #1 & #2:
- Routes public categories (`avatar`, `event_poster`, `article_cover`, `business_image`) to `bucketType: "public"` and sensitive categories (`ticket_payment_proof`, `finance_disbursement_proof`, `finance_tx_proof`, `correspondence_file`, `lpj_attachment`) to `bucketType: "private"`.
- Rejects disallowed MIME (`application/x-msdownload`, `image/svg+xml` on user uploads) with `ApiError(400)`.
- Rejects oversized file (`sizeBytes > maxBytes`) with `ApiError(400)`.
- `sanitizePrivateObjectKey` rejects `../secret.pdf`, `finance/../../etc/passwd`, `/leading/slash.pdf`, `foo\\bar.pdf` with `ApiError(400)`.
- `canAccessPrivateObjectKey` rejects cross-project `finance/proj-other/proof.pdf` for a project manager who only manages `proj-own` (`false`), while allowing `finance/proj-own/proof.pdf` (`true`) and Bendum (`true`).
- Public ticket payment proof upload (`ticket_payment_proof`) and public medpart submission upload (`medpart_submission`) allowed without login only when a valid `entityId` is supplied, while all internal categories require an authenticated active session + role check.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/server/r2.test.ts`
Expected: FAIL (`src/lib/server/r2.ts` not found).

- [ ] **Step 3: Implement `src/lib/server/r2.ts` and the two Route Handlers (`presign-upload` & `presign-download`)**

Use `@aws-sdk/client-s3` configured with `endpoint: https://${accountId}.r2.cloudflarestorage.com`, `region: "auto"`, and `@aws-sdk/s3-request-presigner` (`PutObjectCommand` TTL 120s, `GetObjectCommand` TTL 600s). In `presign-download/route.ts`, enforce prefix-based authorization against `ServerPermissions` before signing any private bucket key.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/server/r2.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/r2.ts src/app/api/v1/storage/presign-upload/route.ts src/app/api/v1/storage/presign-download/route.ts tests/server/r2.test.ts
git commit -m "feat(storage): add Cloudflare R2 2-bucket service and presigned upload/download APIs"
```

---

### Task 7: Brevo Transactional Email Service & Health Endpoint

**Files:**
- Create: `src/lib/server/brevo.ts`
- Create: `src/app/api/v1/health/route.ts`
- Test: `tests/server/brevo.test.ts`

**Interfaces:**
- Consumes: `getBrevoEnv` (`env.ts`), `createSupabaseAdminClient` (`supabase.ts`)
- Produces:
  - `maskEmail(email: string): string` (e.g. `raka.pratama@gmail.com` -> `ra***@gmail.com`)
  - `sendBrevoEmail(input: { toEmail: string; toName?: string; subject: string; htmlContent: string }): Promise<{ messageId: string }>`
  - `sendTicketOtpEmail(input: { toEmail: string; nim: string; otpCode: string; expiresMinutes: number }): Promise<{ messageId: string }>`
  - `sendIssuedTicketEmail(input: { toEmail: string; participantName: string; eventTitle: string; ticketToken: string; scheduleLabel: string; location: string; ticketUrl: string }): Promise<{ messageId: string }>`
  - Route `GET /api/v1/health`

- [ ] **Step 1: Write failing tests in `tests/server/brevo.test.ts`**

Test `maskEmail` on normal and short local-parts, test `sendTicketOtpEmail` calls `https://api.brevo.com/v3/smtp/email` with `api-key` header and correct sender/recipient/OTP payload (mocking `global.fetch`), and test non-2xx Brevo response throws `ApiError(502)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/server/brevo.test.ts`
Expected: FAIL (`src/lib/server/brevo.ts` not found).

- [ ] **Step 3: Implement `src/lib/server/brevo.ts` and `src/app/api/v1/health/route.ts`**

In `GET /api/v1/health`, return `{ ok: true, services: { supabase, r2Configured, brevoConfigured }, timestamp }` without exposing secret values.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/server/brevo.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/brevo.ts src/app/api/v1/health/route.ts tests/server/brevo.test.ts
git commit -m "feat(email): add Brevo transactional email service and health check endpoint"
```

---

### Task 8: Full Phase 1 Verification Gate (`superpowers:verification-before-completion`)

**Files:**
- Test: All tests in `tests/server/*.test.ts`

- [ ] **Step 1: Run complete Vitest suite**

Run: `npm test`
Expected: 0 failures, all unit & schema invariant tests PASS.

- [ ] **Step 2: Run TypeScript typecheck and Next.js production build**

Run (PowerShell): `.\node_modules\.bin\tsc.cmd --noEmit; if ($LASTEXITCODE -eq 0) { npm run build }`
Expected: Exit code 0 (`✓ Compiled successfully`), proving zero type errors and zero Next.js 16 `proxy.ts` / Route Handler compatibility issues.

- [ ] **Step 3: Verify `.env.local` is gitignored and no secrets exist in tracked files**

Run: `git status --short`
Expected: Clean working tree with no `.env.local` or credential strings committed.
