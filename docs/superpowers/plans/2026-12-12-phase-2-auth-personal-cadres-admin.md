# Phase 2: Auth, Personal Area, Cadre NIM Verification, Admin Panel & Live AppDataProvider

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task on `main`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build all Auth, Personal, Bootstrap, Cabinet/Leadership/Structure, Tiered Assignment, Admin, and Cadre Verification API routes backed by Supabase, create the live `<AppDataProvider>` (replacing `localStorage` mock store), and migrate Layout, Auth (6), Personal (7), Admin (18), and Cadre Directory (3) screens off `@/lib/mock/*`.

**Architecture:** All server routes validate sessions with `requireAuth()` and enforce SoD via `src/lib/server/permissions.ts` (`resolveServerPermissions`, `assertCanAssignStructuralRole`), write audit/activity logs via `src/lib/server/logging.ts`, and expose strictly role-scoped payloads via `/api/v1/public/bootstrap` and `/api/v1/me/bootstrap`. Client UI reads via `useAppData()` and mutates via `apiFetch("/api/v1/...")`.

**Tech Stack:** Next.js 16.4.6 (`await cookies()`, `await params`, `src/proxy.ts`), Supabase SSR & Admin, Cloudflare R2 `<FileUploadField>`, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-audit-fitur-data-erd-storage.md` & `docs/superpowers/specs/2026-12-12-audit-konektivitas-upload-etiket-dummy.md`

## Global Constraints
- Never import `next/headers` in client-bundled files; client components import `createSupabaseBrowserClient` from `@/lib/supabase/browser`.
- Strict Segregation of Duties: `/api/v1/me/bootstrap` must NEVER leak `feedback_submissions` to `isSystemAdmin`, NEVER leak `company_partners.pic_private_*` unless `canReadPrivatePartnerPic`, NEVER leak `ticket_reservations` / `issued_tickets` participant PII to `isBendum`, and NEVER leak `audit_logs` unless `canViewAuditLogs`.
- Registration accepts any valid email domain; NIM is immutable after registration (only System Admin can correct NIM via `/api/v1/admin/users/[id]`).
- All photo uploads (`avatar`, `cabinet_branding`, `leadership_photo`, `field_icon`) use `<FileUploadField>` (max 5 MB input -> compressed <= 1 MB).
- Windows PowerShell 5.1: use `; if ($LASTEXITCODE -eq 0) { ... }`, never `&&`.

---

### Task 1: Logging Helpers, Auth APIs (`/api/v1/auth/*`), Profile/Me APIs (`/api/v1/me/*`), Role-Isolated Bootstrap APIs & Expanded `src/proxy.ts`

**Files:**
- Create: `src/lib/server/logging.ts`
- Create: `src/lib/server/bootstrap.ts`
- Create: `src/app/api/v1/auth/{register,login,logout,forgot-password,reset-password,callback}/route.ts`
- Create: `src/app/api/v1/me/route.ts`
- Create: `src/app/api/v1/me/{profile,preferences,membership,bootstrap}/route.ts`
- Create: `src/app/api/v1/public/bootstrap/route.ts`
- Modify: `src/proxy.ts` & `tests/server/proxy.test.ts`
- Create: `tests/server/auth-me-bootstrap.test.ts`

- [ ] **Step 1:** Update `src/proxy.ts` `PROTECTED_PREFIXES` to include `/personal`, `/organization`, `/workspace`, `/admin`, `/approvals`, `/activity`, `/notifications`, `/search`, `/system`, `/calendar` and update `tests/server/proxy.test.ts`.
- [ ] **Step 2:** Implement `src/lib/server/logging.ts` (`recordAuditLog`, `recordActivityLog`, `createUserNotification`) and `src/lib/server/bootstrap.ts` (`buildPublicBootstrapPayload`, `buildAuthenticatedBootstrapPayload` enforcing strict SoD masking & R2 public URL resolution via `resolvePublicAssetUrl`).
- [ ] **Step 3:** Implement `/api/v1/auth/*`, `/api/v1/me/*`, and `/api/v1/public/bootstrap` Route Handlers with Zod validation and canonical `{ ok, data }` / `{ ok: false, error }` responses.
- [ ] **Step 4:** Write and run unit/contract tests in `tests/server/auth-me-bootstrap.test.ts` verifying SoD isolation in bootstrap, NIM immutability on `PATCH /api/v1/me/profile`, and open email registration. Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 5:** Commit cleanly on `main`.

---

### Task 2: Cabinets, Leadership (Ketum/Waketum), Structure, Tiered Assignments, Admin & Cadre NIM Registry/Verification APIs

**Files:**
- Create: `src/app/api/v1/cabinets/route.ts` & `src/app/api/v1/cabinets/[id]/route.ts`
- Create: `src/app/api/v1/cabinets/[id]/{leadership,fields,compartments,master-positions,services,archive-readiness,archive}/route.ts`
- Create: `src/app/api/v1/cabinets/[id]/fields/[fieldId]/route.ts`
- Create: `src/app/api/v1/cabinets/[id]/compartments/[compId]/route.ts`
- Create: `src/app/api/v1/cabinets/[id]/master-positions/[posId]/route.ts`
- Create: `src/app/api/v1/assignments/route.ts`, `src/app/api/v1/assignments/{leadership,staff}/route.ts`, `src/app/api/v1/assignments/[id]/end/route.ts`
- Create: `src/app/api/v1/admin/{system-admins,audit}/route.ts`, `src/app/api/v1/admin/users/[id]/route.ts`
- Create: `src/app/api/v1/cadres/route.ts`, `src/app/api/v1/cadres/registry/route.ts`, `src/app/api/v1/cadres/[id]/{route,track-record,verify,reject}/route.ts`
- Create: `tests/server/cabinets-admin-cadres.test.ts`

- [ ] **Step 1:** Implement all Cabinet, Leadership (`ketum`/`waketum`), Field/Compartment/MasterPosition, Service/Policy (`cabinet_service_assignments` + `lpj_reviewer_scope`), Archive (`archive_cabinet_cascade` RPC), Tiered Assignment (`assertCanAssignStructuralRole`), System Admin (anti-self-revoke), User Status/NIM Admin correction, Audit Log (JSON + CSV), and Cadre Registry + Verification (`"Jadikan Akun Kader"` generating unique `member_id` e-KTA; reject keeping `profiles.nim` intact) routes.
- [ ] **Step 2:** Write and run `tests/server/cabinets-admin-cadres.test.ts` covering tiered assignment (Admin vs Kakom, Bendum/Sekum 409), anti-self-revoke on system admins, NIM verification & rejection preserving NIM, and Ketum/Waketum leadership upsert. Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 3:** Commit cleanly on `main`.

---

### Task 3: Live `AppDataProvider`, Root Layout Cutover, Shared Navigation/Shell, Auth (6) & Personal (7) UI Cutover

**Files:**
- Create: `src/lib/client/api.ts`
- Create: `src/lib/client/app-data.tsx`
- Modify: `src/app/layout.tsx` (mount `<AppDataProvider>`, remove `<DemoControlCenter />` and `http://localhost:8400/live.js`)
- Modify: `src/components/layout/{dashboard-shell,dashboard-sidebar,dashboard-topbar,public-navbar,command-palette}.tsx`
- Modify: `src/app/(auth)/{masuk,daftar,lupa-password,reset-password,verifikasi-email,status-akun}/page.tsx`
- Modify: `src/app/personal/{dashboard,profil,keanggotaan,aktivitas,notifikasi,keamanan}/page.tsx`, `src/app/personal/aktivitas/[id]/page.tsx`, `src/components/personal/kta-modal.tsx`

- [ ] **Step 1:** Build `src/lib/client/api.ts` (`apiFetch`, `ClientApiError`) and `src/lib/client/app-data.tsx` (`<AppDataProvider>`, `useAppData()`).
- [ ] **Step 2:** Update `src/app/layout.tsx` and all 5 shared layout components (`dashboard-shell`, `dashboard-sidebar`, `dashboard-topbar`, `public-navbar`, `command-palette`) to use `useAppData()` and real logout (`POST /api/v1/auth/logout`), removing all `@/lib/mock/*` imports and `"usr-demo-01"` fallbacks.
- [ ] **Step 3:** Migrate all 6 Auth pages to `/api/v1/auth/*` (removing `DEMO_PASSWORD`, `"246810"`, and quick-login demo buttons) and all 7 Personal pages + `kta-modal.tsx` (wiring `<FileUploadField category="avatar">` in `personal/profil/page.tsx`, real Supabase password update & TOTP MFA in `personal/keamanan/page.tsx`, and live `cabinet_assignments` + e-KTA in `personal/keanggotaan/page.tsx`).
- [ ] **Step 4:** Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 5:** Commit cleanly on `main`.

---

### Task 4: Admin Panel (18 Pages) & Cadre Directory (3 Pages) UI Cutover

**Files:**
- Modify: all 18 `src/app/admin/**/*.tsx` pages (`dashboard`, `audit`, `jabatan`, `modul`, `pengguna`, `permission`, `struktur`, `cabinets/page.tsx`, `cabinets/form/page.tsx`, `cabinets/[cabinetId]/{page,archive,audit,modules,permissions,structure,users}/page.tsx`, `cabinets/[cabinetId]/units/[unitId]/page.tsx`, `cabinets/[cabinetId]/users/[userId]/page.tsx`)
- Modify: all 3 `src/app/organization/directory/cadres/**/*.tsx` pages (`page.tsx`, `[cadreId]/page.tsx`, `verification/page.tsx`)

- [ ] **Step 1:** Migrate all 18 Admin pages to `useAppData()` + `/api/v1/cabinets/*`, `/api/v1/assignments/*`, `/api/v1/admin/*`, `/api/v1/cadres/*`, wiring `<FileUploadField>` for `cabinet_branding` (Cabinet Logo), `leadership_photo` (Ketum & Waketum profiles), and `field_icon` (Field Icons), and removing `DEFAULT_POSITIONS` and all `@/lib/mock/*` imports.
- [ ] **Step 2:** Migrate all 3 Cadre Directory pages (`cadres`, `[cadreId]`, `verification`) to `useAppData()` + `/api/v1/cadres/*` & `/api/v1/cadres/registry`.
- [ ] **Step 3:** Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 4:** Commit cleanly on `main`.
