# Phase 1.5: Upload Compression (5 MB -> <= 1 MB), Event-Unique E-Ticket PDF/Email/Barcode & Live Supabase Push

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task on `main`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Push all canonical Supabase migrations & seed to live Postgres 17 (`pnurotpddeipbpeatjwq`), enforce max 5 MB input -> <= 1 MB compressed image uploads across all R2 categories + reusable UI uploader, and implement event-unique ticket tokens (`EVT-<EVENT6>-<RAND12>`) with downloadable E-Ticket PDF (`pdf-lib` + QR + Code128 barcode) and Brevo email template.

**Architecture:** Extends Phase 1 Foundation with migration `0004` (fixing `ticket_delivery_logs` Bendum exclusion and event-bound token format in `reserve_event_ticket`), splits client-safe `src/lib/supabase/browser.ts`, tightens `r2.ts` to 1 MB for all image MIME types while adding client Canvas compression (`5 MB -> <= 1 MB`) and `<FileUploadField>`, and adds `src/lib/server/ticket-pdf.ts` + `/api/v1/ticketing/tickets/[token]/{pdf,qr,barcode}` + Brevo attachment support.

**Tech Stack:** Next.js 16.4.6, TypeScript 5.7, Supabase CLI v2.114.0 (`pnurotpddeipbpeatjwq`), Cloudflare R2, Brevo, `pdf-lib`, `qrcode`, `bwip-js`, `html5-qrcode`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-audit-konektivitas-upload-etiket-dummy.md`

## Global Constraints
- Never commit `.env.local` or print secret values.
- Windows PowerShell 5.1: use `; if ($LASTEXITCODE -eq 0) { ... }`, never `&&`.
- All image uploads MUST accept max `5 MB` input at client and compress to `<= 1 MB` (`1_048_576` bytes), enforced at `src/lib/server/r2.ts` for ALL `image/*` MIME types across all pure-image and hybrid categories.
- E-Ticket PDF and Brevo email MUST display: `EVENT HIPMI PT TELKOM`, `Kabinet <active cabinet name>` (dynamic, e.g. `Kabinet ARTHAKARSA`), Nama Event, Hari/Tanggal/Jam (WIB)/Lokasi, participant info, and scannable QR + 1D Code128 barcode encoding the event-unique `ticket_token` (`EVT-<EVENT6>-<RAND12>`).
- Never import `next/headers` in client-bundled files (`src/lib/supabase/browser.ts` must stay strictly browser-safe).

---

### Task 1: Migration `0004`, Client-Safe Supabase Browser Helper, `getAppUrl`, Seed Medpart Packages & Live DB Push

**Files:**
- Create: `supabase/migrations/202612120004_phase_1_5_ticket_token_and_rls_fixes.sql`
- Modify: `supabase/seed.sql`
- Modify: `src/lib/server/env.ts`
- Create: `src/lib/supabase/browser.ts`
- Modify: `src/lib/server/supabase.ts`
- Modify: `tests/server/sql-migrations.test.ts`
- Modify: `tests/server/env.test.ts`

**Interfaces:**
- Produces:
  - `getAppUrl(): string` in `src/lib/server/env.ts`
  - `createSupabaseBrowserClient()` in `src/lib/supabase/browser.ts` (re-exported from `src/lib/server/supabase.ts`)
  - SQL migration `0004` fixing `ticket_delivery_logs_select_authorized` (excluding `bendum` & unrelated staff) and upgrading `reserve_event_ticket` free ticket token to `'EVT-' || upper(substr(replace(p_event_id::text, '-', ''), 1, 6)) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))`
  - Seeded 3 `medpart_packages` rows in `supabase/seed.sql`
  - Live remote database (`pnurotpddeipbpeatjwq`) migrated and seeded.

- [ ] **Step 1:** Add failing tests in `tests/server/sql-migrations.test.ts` (asserting `0004` replaces `ticket_delivery_logs_select_authorized` excluding `bendum`, updates `reserve_event_ticket` to `EVT-` + 6-char event prefix + 12-char random hex, and `seed.sql` seeds `medpart_packages`) and `tests/server/env.test.ts` (asserting `getAppUrl()` defaults to `http://localhost:3000` and strips trailing slashes).
- [ ] **Step 2:** Implement `0004`, `seed.sql` medpart packages, `getAppUrl()`, and `src/lib/supabase/browser.ts` (re-exported by `src/lib/server/supabase.ts`).
- [ ] **Step 3:** Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 4:** Push migrations & seed to live Supabase:
  `supabase link --project-ref pnurotpddeipbpeatjwq --yes; if ($LASTEXITCODE -eq 0) { supabase db push --project-ref pnurotpddeipbpeatjwq --include-seed --yes }`
  Verify live tables & seed row counts via Node script against `createSupabaseAdminClient()`.
- [ ] **Step 5:** Commit changes cleanly on `main`.

---

### Task 2: Unified Image Upload Policy & Compression Pipeline (Max 5 MB Input -> <= 1 MB Compressed)

**Files:**
- Modify: `src/lib/server/r2.ts`
- Modify: `tests/server/r2.test.ts`
- Create: `src/lib/client/image-upload.ts`
- Create: `tests/server/image-upload.test.ts`
- Create: `src/components/shared/file-upload-field.tsx`

**Interfaces:**
- Produces:
  - `src/lib/server/r2.ts`: adds `leadership_photo`, `field_icon`, `project_cover`; adds `"image/webp"` to `PRIVATE_PROOF_MIMES`; enforces `MAX_STORED_IMAGE_BYTES = 1 * 1024 * 1024` for ALL `image/*` MIME types across pure-image and hybrid categories (keeping `5 * 1024 * 1024` for PDF on hybrid categories); allows `canManageArticles || canReviewMedpart || isSystemAdmin` on `cms_media`; exports `resolvePublicAssetUrl(objectKey: string | null | undefined): string | null`.
  - `src/lib/client/image-upload.ts`: `MAX_RAW_UPLOAD_BYTES` (`5 MB`), `MAX_COMPRESSED_IMAGE_BYTES` (`1 MB`), `validateRawUploadFile(file, allowedMimes)`, `compressImageToMax1MB(file, opts?)`, `uploadAssetToR2({ file, category, entityId, preserveSharpness? })`, `fetchPrivateDownloadUrl(objectKey)`.
  - `src/components/shared/file-upload-field.tsx`: reusable `<FileUploadField>` component.

- [ ] **Step 1:** Write failing tests in `tests/server/r2.test.ts` (1 MB enforcement for `image/*` on pure & hybrid categories, 5 MB PDF allowed on hybrid categories, new categories `leadership_photo`, `field_icon`, `project_cover`, `image/webp` allowed on private proofs, `resolvePublicAssetUrl`) and `tests/server/image-upload.test.ts` (reject > 5 MB input, compress > 1 MB image to <= 1 MB via mockable encoder, upload presign + PUT flow).
- [ ] **Step 2:** Implement updates in `r2.ts`, `src/lib/client/image-upload.ts`, and `src/components/shared/file-upload-field.tsx`.
- [ ] **Step 3:** Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 4:** Commit changes cleanly on `main`.

---

### Task 3: Event-Bound Ticket Token, E-Ticket PDF (`pdf-lib` + QR + Code128 Barcode), Brevo Template & Asset Routes

**Files:**
- Modify: `package.json` (install `pdf-lib`, `qrcode`, `bwip-js`, `html5-qrcode`, `-D @types/qrcode`)
- Create: `src/lib/server/ticket-pdf.ts`
- Create: `tests/server/ticket-pdf.test.ts`
- Modify: `src/lib/server/brevo.ts`
- Modify: `tests/server/brevo.test.ts`
- Create: `src/app/api/v1/ticketing/tickets/[token]/pdf/route.ts`
- Create: `src/app/api/v1/ticketing/tickets/[token]/qr/route.ts`
- Create: `src/app/api/v1/ticketing/tickets/[token]/barcode/route.ts`

**Interfaces:**
- Produces:
  - `generateEventBoundTicketToken(eventId: string): string` (`EVT-<EVENT6>-<RAND12>`)
  - `formatEventScheduleWib(startIso: string, endIso?: string | null): { dayLabel: string; dateLabel: string; timeLabel: string; combinedLabel: string }`
  - `renderTicketQrPng(ticketToken: string): Promise<Buffer>`
  - `renderTicketBarcodePng(ticketToken: string): Promise<Buffer>`
  - `generateTicketPdfBytes(input: TicketPdfInput): Promise<Uint8Array>`
  - Updated `sendBrevoEmail` (`attachments?: Array<{ name: string; content: string }>`) & `sendIssuedTicketEmail` (branded `EVENT HIPMI PT TELKOM` + `Kabinet <cabinetName>` + structured Hari/Tanggal/Jam/Lokasi + inline hosted QR/Barcode PNG + PDF attachment)
  - Routes `GET /api/v1/ticketing/tickets/[token]/{pdf,qr,barcode}`

- [ ] **Step 1:** Install `pdf-lib qrcode bwip-js html5-qrcode` and `-D @types/qrcode`.
- [ ] **Step 2:** Write failing tests in `tests/server/ticket-pdf.test.ts` and extend `tests/server/brevo.test.ts`.
- [ ] **Step 3:** Implement `src/lib/server/ticket-pdf.ts`, update `src/lib/server/brevo.ts`, and create the 3 ticket asset routes.
- [ ] **Step 4:** Run `npm test` and `.\node_modules\.bin\tsc.cmd --noEmit`.
- [ ] **Step 5:** Commit changes cleanly on `main`.
