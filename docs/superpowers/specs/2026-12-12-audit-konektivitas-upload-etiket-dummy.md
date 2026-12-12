# Audit Menyeluruh: Konektivitas Backend/DB, Upload Kompresi (5 MB → ≤ 1 MB), E-Tiket PDF/Email Barcode & Penghapusan Data Dummy

**Tanggal Audit:** 2026-12-12  
**Branch Diaudit:** `feat/phase-1-foundation` (`33164578`)  
**Status Phase 1 Foundation:** Lulus 164/164 test, `tsc --noEmit` 0 error, `next build` 119/119 route + `Proxy`.

---

## 1. Status Konektivitas Backend & Database Saat Ini

| Lapisan | Status Saat Ini | Detail Fakta di Codebase |
|---|---|---|
| **Skema DB & Keamanan Supabase** | ✅ Siap (belum dipush ke remote) | 48 tabel (`0001`), 48 tabel RLS + SoD (`0002`), 5 atomic RPC (`0003`), `seed.sql`, `supabase/config.toml` |
| **Server Core Utilities** | ✅ Siap & Teruji | `env.ts`, `supabase.ts`, `proxy.ts`, `permissions.ts`, `http.ts`, `r2.ts`, `brevo.ts` |
| **API Route Handlers (`/api/v1/*`)** | ⚠️ Baru 3 dari 16 grup | Baru ada `GET /api/v1/health`, `POST /api/v1/storage/presign-upload`, `GET /api/v1/storage/presign-download`. **13+ grup domain CRUD belum dibuat** (memang masuk jadwal Plans 2–5). |
| **Konektivitas Frontend → API** | ❌ 0 file terhubung | **0 file** di `src/` yang memanggil `fetch('/api/v1/...')`. **154 file** masih mengimpor `@/lib/mock/store` / `@/lib/mock/seed` (`localStorage`). |

### Sebaran 154 File yang Masih Memakai `@/lib/mock/*`
- **Public Portal:** 26 file (`page.tsx`, `aktivitas/*`, `karya-kader/*`, `kotak-suara`, `organisasi/*`, `pendaftaran/*`, `tiket/[id]`)
- **Auth:** 6 file (`masuk`, `daftar`, `lupa-password`, `reset-password`, `status-akun`, `verifikasi-email`)
- **Personal Area:** 7 file aktif (`dashboard`, `profil`, `keanggotaan`, `aktivitas`, `aktivitas/[id]`, `notifikasi`, `keamanan`)
- **Organization Ops:** 63 file (Core/Monitoring: 7, CMS: 13, Correspondence: 7, Directory: 8, Documents/LPJ: 6, Events/Ticketing: 12, Finance: 10)
- **Workspace:** 11 file (`workspace/[workspaceId]/*`, `workspace/projects/[projectId]/*`)
- **Admin Panel:** 18 file (`admin/*`, `admin/cabinets/*`)
- **Shared Components:** 14 file (`dashboard-shell`, `sidebar`, `topbar`, `public-navbar`, `command-palette`, `demo-control-center`, `cabinet-members-directory`, `cabinet-org-chart`, `create-project-modal`, `finance-modals`, `letter-modals`, `business-form-modal`, `agenda-ticket-showcase`, `pillars-section`)
- **Shared Routes & Demo:** 9 file (`__demo`, `activity`, `approvals`, `calendar/events/*`, `notifications`, `search`, `system/*`)

---

## 2. Audit Seluruh Titik Upload Foto & File (Aturan Baru: Maks. 5 MB Input → Auto-Kompres ≤ 1 MB)

### A. 9 Kategori Foto Murni (`hipmi-public-media`)
*Semua saat ini belum punya UI upload R2 atau masih text URL, dan limit di `r2.ts` masih bervariasi 2–5 MB.*

| Kategori R2 | Limit Saat Ini | Lokasi UI Terkait | Target Baru |
|---|---|---|---|
| `avatar` | 2 MB | `personal/profil/page.tsx` (belum ada input upload) | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `cabinet_branding` | 3 MB | `admin/cabinets/form`, `admin/cabinets/page.tsx` + foto Ketum/Waketum & ikon Bidang | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `project_logo` | 3 MB | `workspace/projects/[projectId]`, `create-project-modal`, `projects/form` (+ cover proker) | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `event_poster` | 5 MB | `organization/events/page.tsx`, `events/[eventId]`, `calendar/events/form` | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `event_qris` | 5 MB | `organization/events/page.tsx`, `events/[eventId]` | Input ≤ 5 MB → kompres tajam ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `article_cover` | 3 MB | `organization/cms/articles`, `articles/form` | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `cms_media` | 5 MB | `organization/cms/media` | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `medpart_qris` | 5 MB | `organization/cms/medpart/packages`, `medpart/page.tsx` | Input ≤ 5 MB → kompres tajam ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |
| `business_image` | 3 MB | `components/personal/business-form-modal.tsx` | Input ≤ 5 MB → kompres ≤ 1 MB (`r2.ts` `maxBytes = 1 MB`) |

*(Catatan: tambah juga kategori `leadership_photo` / gunakan `cabinet_branding` agar Admin bisa upload foto profil Ketum & Waketum ke `cabinet_leadership_profiles.photo_key`, serta `field_icon` / `cabinet_branding` untuk `fields.icon_key`.)*

### B. 5 Kategori Hybrid (Foto atau PDF)
*Jika file berupa foto (`jpeg/png/webp`): input ≤ 5 MB → dikompres otomatis menjadi ≤ 1 MB di client sebelum upload ke R2; server `r2.ts` menegakkan `maxImageBytes = 1 MB`. Jika PDF: tetap maksimal 5 MB.*

| Kategori R2 | Bucket | Limit Saat Ini | Lokasi UI & Masalah Saat Ini |
|---|---|---|---|
| `achievement_doc` | `public` | 5 MB | `cms/achievements` & `form` (masih input URL) |
| `ticket_payment_proof` | `private` | 5 MB | `pendaftaran/[id]/bayar` (masih div palsu hardcode `"bukti_transfer_qris_telkom.jpg"`, tidak ada `<input type="file">`) |
| `medpart_submission` | `private` | 10 MB | `aktivitas/media-partner/ajukan` (masih URL Google Drive; belum ada upload poster & bukti bayar) |
| `finance_tx_proof` | `private` | 5 MB | `finance-modals.tsx` (masih `FileReader.readAsDataURL` base64 ke `localStorage`!); `transactions/form` belum ada upload |
| `finance_disbursement_proof` | `private` | 5 MB | `finance-modals.tsx` (hanya simpan nama file); `disbursements/page.tsx` belum ada input bukti |

### C. 4 Kategori Dokumen Non-Foto (`hipmi-private-vault`)
- `correspondence_file` (PDF/DOCX, maks. 10 MB — atau link Google Docs)
- `finance_proposal` (PDF/XLSX, maks. 10 MB)
- `document_file` (PDF/DOCX/XLSX/ZIP, maks. 20 MB)
- `lpj_attachment` (PDF/ZIP, maks. 20 MB)

### D. Arsitektur Pipeline Kompresi Foto (5 MB → ≤ 1 MB)
1. **Shared Client Utility (`src/lib/client/image-upload.ts`) + Komponen Reusable (`src/components/shared/image-upload-field.tsx`):**
   - Validasi awal di browser: tolak langsung jika ukuran file asli `> 5 MB` (5.242.880 byte) atau tipe tidak valid.
   - Jika bertipe gambar (`image/jpeg`, `image/png`, `image/webp`): kompres otomatis menggunakan Canvas (`createImageBitmap` + iterasi dimensi maks. 1920px & penurunan kualitas bertahap) sampai hasil `<= 1 MB` (1.048.576 byte). Khusus `event_qris` & `medpart_qris` pertahankan ketajaman kontras agar QRIS tetap 100% mudah di-scan.
   - Minta URL presigned ke `POST /api/v1/storage/presign-upload` dengan ukuran & MIME hasil kompresi, lalu `PUT` langsung ke Cloudflare R2.
2. **Pengetatan Server (`src/lib/server/r2.ts`):**
   - Tambahkan `image/webp` ke `PRIVATE_PROOF_MIMES` (atau kompresor mengeluarkan `image/jpeg` untuk bukti transfer).
   - Pisahkan batas `maxImageBytes = 1 * MB` vs `maxDocumentBytes = 5 * MB` (atau `10 * MB` untuk dokumen) di `validateUploadInput()` sehingga **tidak mungkin ada gambar > 1 MB masuk ke R2** meskipun seseorang memanggil API langsung tanpa UI.

---

## 3. Audit E-Tiket PDF, Barcode Kehadiran & Template Email Brevo

### Temuan Masalah Saat Ini
1. **Belum ada library PDF & QR/Barcode** di `package.json` (`pdf-lib`, `qrcode`, `bwip-js` belum terpasang).
2. **`src/app/tiket/[id]/page.tsx` & `src/components/personal/ticket-qr-modal.tsx`:**
   - Nama kabinet masih hardcode (`ARTHAKARSA`), jam acara masih hardcode (`"Pintu dibuka pukul 08:30 WIB"`), barcode masih array dekoratif palsu `[3, 1, 4, 1, 5, 9, ...]`, tombol PDF hanya memanggil `window.print()`.
3. **`src/lib/server/brevo.ts` (`sendIssuedTicketEmail`):**
   - Belum mendukung `attachment` PDF base64 di `sendBrevoEmail`.
   - Template email belum memuat format resmi yang diminta (`EVENT HIPMI PT TELKOM`, `Kabinet <aktif>`, detail hari/tanggal/jam/waktu terstruktur, barcode kehadiran yang bisa di-scan).
4. **Scanner (`events/[eventId]/scanner/page.tsx`):**
   - Mencocokkan token yang di-scan lewat `ticket.ticket_token.toUpperCase() === trimmed`, namun belum menggunakan kamera QR/barcode sungguhan.

### Desain Target E-Tiket PDF & Email Resmi
- **Library:** `pdf-lib` (generate PDF rapi di server & browser), `qrcode` (QR kehadiran PNG/DataURL), `bwip-js` (Barcode 1D Code128 PNG) — keduanya men-encode **`issued_tickets.ticket_token`** persis sama dengan format scanner `ATT-02`.
- **Format Wajib pada PDF E-Tiket & Template Email Brevo:**
  1. Header resmi: **`EVENT HIPMI PT TELKOM`**
  2. Sub-header kabinet aktif dari DB: **`Kabinet ARTHAKARSA`** *(dinamis dari `cabinets.name` yang `status = 'active'`)*
  3. **Nama Event** & Kategori Tiket
  4. **Hari, Tanggal, Jam/Waktu (WIB), dan Lokasi** *(diambil langsung dari `events.schedule_start`, `events.schedule_end`, `events.location`)*
  5. **Identitas Peserta:** Nama Lengkap, NIM, Email, Kode Tiket (`ticket_token`)
  6. **Barcode Kehadiran (QR Code + Barcode 1D Code128)** yang langsung bisa di-scan di meja registrasi/presensi.
- **Alur Otomatis:**
  - Event gratis (`price = 0`) atau setelah panitia verifikasi pembayaran (`paid`): server menerbitkan `issued_tickets`, men-generate buffer **PDF E-Tiket**, mengirim email via **Brevo** (template HTML ber-barcode + lampiran `E-Ticket-<ticket_token>.pdf`), dan mencatat hasil pengiriman ke `ticket_delivery_logs`.
  - Endpoint `GET /api/v1/ticketing/tickets/:token/pdf` menyediakan unduh PDF E-Tiket langsung dari halaman `/tiket/[id]` dan Personal Area.

---

## 4. Audit Penghapusan Data Dummy & Hardcode (Target: 0 Data Palsu)

Seluruh sumber dummy berikut akan dihapus/diganti ke database Supabase secara bertahap di Plans 2–5:
1. **Hapus total di akhir cutover (Plan 5):** `src/lib/mock/store.ts`, `src/lib/mock/seed.ts`, `src/app/__demo/page.tsx`, `src/components/demo/demo-control-center.tsx`.
2. **Ganti ke DB (`cms_site_settings`, `cabinets`, `cabinet_leadership_profiles`, `fields`, `compartments`, `cabinet_assignments`, `events`, `articles`, `cadre_businesses`, `achievements`, `medpart_packages`):**
   - `hero-config.ts`, `benefit-section.tsx`, `business-achievement-showcase.tsx`, `logo-philosophy-section.tsx`, `pillars-section.tsx`, `public-footer.tsx`
   - `tentang-kami/page.tsx`, `karya-kader-data.ts`, `aktivitas-data.ts`, `bidang-data.ts`, `project-data.ts`
   - `cabinet-presidium-spotlight.tsx`, `cabinet-org-chart.tsx`, `cabinet-members-directory.tsx`, `cabinet-logo-mindmap.tsx`, `cabinet-header-hero.tsx`
   - Semua fallback OTP `"246810"`, `DEMO_PASSWORD`, `DEMO-TKT-*`, `MP-DEMO-*`, `OP-DEMO-DESK`, `usr-demo-01`, dan tombol quick-login demo di halaman Auth.

---

## 5. Rencana Eksekusi Bertahap (Rapi & Terisolasi)

1. **Plan 1.5 (Upgrade Foundation — sebelum lanjut ke CRUD):**
   - Pipeline upload foto **maks. 5 MB → auto-kompres ≤ 1 MB** (`r2.ts` + `src/lib/client/image-upload.ts` + `<ImageUploadField>`).
   - Generator **E-Tiket PDF (`pdf-lib` + QR & Barcode 1D Code128)** + upgrade **Brevo Email Template** (`EVENT HIPMI PT TELKOM` / `Kabinet <aktif>` / hari-tanggal-jam-lokasi / barcode kehadiran + lampiran PDF).
   - Tutup 1 celah RLS carry-forward (`ticket_delivery_logs_select_authorized` blokir `bendum` dari baca `recipient_email`).
2. **Plan 2 — Auth, Personal, Verifikasi NIM & Admin Panel** (`/api/v1/auth/*`, `/me/*`, `/cabinets/*`, `/assignments/*`, `/admin/*`, `/cadres/*` + cabut mock di Auth, Personal, Admin & Shell).
3. **Plan 3 — Workspace, Proker 360, Pleno & Kalender** (`/api/v1/projects/*`, `/pleno-notes`, `/calendar` + cabut mock di Workspace & Kalender).
4. **Plan 4 — Operasional Inti** (`/api/v1/correspondence/*`, `/finance/*`, `/documents/*`, `/lpj/*` + cabut mock & `FileReader` base64).
5. **Plan 5 — Portal Publik, Ticketing 180s + E-Tiket PDF/Email + Scanner, 7 Layanan Khusus & Cutover Total** (hapus total `src/lib/mock/*`, `__demo`, & seluruh data hardcode + verifikasi akhir).
