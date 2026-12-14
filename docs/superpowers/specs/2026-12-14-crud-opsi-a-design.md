# Design Spec: Percepatan CRUD dengan Targeted State Patching & Optimistic UI (Opsi A1)

**Tanggal:** 14 Desember 2026  
**Status:** Draft untuk Builder Check & Persetujuan Pengguna  
**Cakupan:** Percepatan seluruh operasi Create/Read/Update/Delete (CRUD) pada Aplikasi HIPMI Central (`src/lib/client/*`, `src/app/**`, `src/components/**`, `src/lib/server/bootstrap.ts`, serta normalisasi payload mutasi di `/api/v1/**`). Pembelian tiket & waiting room (Opsi B) berada di luar cakupan dokumen ini dan dikerjakan terpisah setelah inisiatif CRUD ini selesai.

---

## 1. Tujuan & Alasan Perubahan (Intent & Why)

Hasil audit pada sistem saat ini menunjukkan:
- Query database PostgreSQL di Supabase sendiri cepat (rata-rata 1,19–2,45 ms per statement pada sampel `pg_stat_statements` yang tercatat di `docs/RENCANA_PERFORMA_CRUD_DAN_ANTREAN_TIKET.md`).
- Penyebab utama lamanya respons setiap klik simpan, edit, hapus, atau ubah status adalah pola **`await refresh()` global** yang terpanggil di **123 titik** (`114` pemanggilan eksplisit `await refresh(...)` ditambah pemanggilan dalam `Promise.all`) di seluruh halaman Admin, Organisasi, Workspace, dan Personal.
- Setiap `refresh()` memanggil `GET /api/v1/me/bootstrap` (`Cache-Control: private, no-store`) yang mengeksekusi **46 query paralel** di `buildAuthenticatedBootstrapPayload` (`src/lib/server/bootstrap.ts`), serta `GET /api/v1/public/bootstrap` (18 query paralel jika cache publik 20 detik sudah kedaluwarsa atau ter-invalidasi oleh event `hipmi:api-mutation`).
- Akibatnya, mengubah 1 item (misalnya memindahkan kartu Task Board, menandai notifikasi terbaca, mengedit 1 bidang, atau memperbarui status surat) memaksa browser menunggu seluruh dataset aplikasi diunduh dan dipetakan ulang (`mapBootstrapToStore`) sebelum UI merespons.

**Tujuan:**
1. Menghilangkan refetch bootstrap global pada operasi CRUD satuan agar UI langsung diperbarui secara lokal dari respons server maupun secara optimistis.
2. Menetapkan batasan keamanan tegas: operasi transaksional sensitif (keuangan, approval, kuota, verifikasi bayar, izin akses) tetap menunggu komit server sebelum dinyatakan berhasil, lalu menambal hanya slice data terkait.
3. Mengurangi ukuran & jumlah pembacaan tidak perlu di `/api/v1/me/bootstrap` untuk sesi aktif.

---

## 2. Batasan, Non-Goals, & Anti-Goals

### Goals
- Mengganti pola `await refresh()` pada operasi CRUD dengan **Targeted State Patching** dan **Optimistic UI (dengan rollback)** melalui `AppDataProvider`.
- Menjaga sinkronisasi antara slice state privat (`me`) dan cache publik (`publicCacheRef` 20 detik di `AppDataProvider`) sehingga navigasi antar-halaman tidak menampilkan data usang.
- Memastikan seluruh rute `/api/v1/**` yang dipanggil mengembalikan objek/identitas hasil mutasi dengan bentuk yang kompatibel dengan tipe `BootstrapPayload`.
- Tetap menjaga seluruh aturan bisnis: isolasi role/kabinet (SoD), audit trail wajib (`recordAuditLog`), batas upload 5 MB & kompresi gambar <= 1 MB, serta integrasi Supabase, Cloudflare R2, dan Brevo.

### Non-Goals
- Alur antrean tunggu & reservasi tiket (Opsi B: `ticket_queue_controls`, `ticket_queue_entries`, `TicketWaitingGate`, `POST /api/v1/ticketing/queue`, `POST /api/v1/ticketing/reservations`, `reserve_event_ticket`, serta pengiriman PDF/email tiket) **tidak diubah** pada pekerjaan ini. Halaman pembelian/operasional tiket hanya disentuh sebatas menghapus pemanggilan refetch bootstrap global (`refresh()`), tanpa mengubah semantik reservasi atomik maupun antrean.
- Tidak mengganti keseluruhan manajemen state menjadi library baru (seperti TanStack Query) dengan menulis ulang seluruh skema pagination/fetching semua modul sekaligus.
- Tidak menerapkan migrasi database produksi pada fase ini.

### Anti-Goals (Hal yang Dilarang)
- **Dilarang mengganti `await refresh()` menjadi `void refresh()`** (fire-and-forget), karena tetap menembak 46 query berulang ke backend dan menimbulkan race condition state.
- **Dilarang melakukan optimistic commit** untuk: pencairan/persetujuan dana, verifikasi bayar tiket/medpart, klaim kuota tiket, persetujuan LPJ/surat resmi, penutupan proker/kabinet, maupun perubahan hak akses/`is_system_admin`.
- **Dilarang membocorkan data antar role/kabinet** melalui cache lokal saat user logout, ganti akun, atau ganti kabinet aktif (`clearPublicAndMeCache` wajib jalan pada event auth/switch).

---

## 3. Pendekatan yang Dipertimbangkan (Approaches)

1. **Opsi A1 — Targeted State Patching + Optimistic UI pada `AppDataProvider` (Dipilih Pengguna):**
   - Memperluas `AppDataProvider` (`src/lib/client/app-data.tsx`) dengan primitives `patchPayload`, helper CRUD slice (`upsertEntity`, `removeEntity`, `patchEntity`), serta helper eksekusi optimistis (`runOptimisticMutation`) dengan snapshot rollback otomatis.
   - Mutasi tetap memanggil endpoint `/api/v1/**` yang sama, lalu respons `{ ok: true, data: ... }` langsung di-merge ke slice `BootstrapPayload` yang relevan dan meng-update `publicCacheRef` bila menyentuh slice publik.
   - *Trade-off:* Minim risiko regresi karena seluruh 15 modul tetap memakai `useAppData()` (`store`, `data`, `uiPermissions`) tanpa menulis ulang puluhan endpoint list/pagination sekaligus, namun langsung memutus ketergantungan pada `await refresh()`.
2. **Opsi A2 — Migrasi Total ke Per-Page Query Cache (TanStack Query / SWR):**
   - Menghapus `me/bootstrap` dan memaksa setiap halaman mengambil data via endpoint paginasi masing-masing.
   - *Trade-off:* Paling ideal untuk skala ratusan ribu baris jangka panjang, tetapi membutuhkan rewrite besar pada puluhan halaman dan memecah kalkulasi `uiPermissions` & `store` lintas modul secara serentak.

**Alasan Pilihan:** Pengguna memilih **Opsi A (Opsi A1)** agar perbaikan kecepatan terasa instan di seluruh fitur tanpa menghentikan stabilitas 15 modul yang sudah terintegrasi penuh.

---

## 4. Desain Arsitektur & Detail Teknis

### 4.1 Perluasan `AppDataProvider` (`src/lib/client/app-data.tsx`)

Tambahkan method baru ke `AppDataContextValue` (bersifat aditif, tidak memecah pemanggil lama):

1. **`patchPayload(updater: (prev: BootstrapPayload) => BootstrapPayload, options?: { touchesPublicSlice?: boolean }): void`**
   - Memperbarui `data` via `setData(updater)` secara sinkron pada sesi aktif.
   - **Keamanan Cache Publik (Anti-Leak):** `patchPayload` **tidak pernah** menuliskan entitas privat atau item berstatus `draft` ke `publicCacheRef.current`. Jika `options?.touchesPublicSlice` bernilai `true` (mutasi menyentuh slice publik seperti `cabinets`, `leadershipProfiles`, `fields`, `compartments`, `projects`, `projectProgressNotes`, `calendarEvents`, `events`, `ticketTypes`, `articles`, `businesses`, `achievements`, `medpartPackages`, `cmsSettings`), `patchPayload` cukup mengosongkan `publicCacheRef.current = null` tanpa menaikkan `publicVersionRef` dan tanpa memanggil `refresh()`—sehingga UI aktif tetap terbarui instan (`0 ms`), dan jika suatu saat cache publik diminta ulang (mis. logout atau reload), `public/bootstrap` tetap mengambil data tersaring & termasking resmi dari server.
   - `clearAppDataCaches()` wajib dipanggil pada event auth (`login`, `logout`, `register`, `verify-email`) dan perpindahan akun/kabinet agar tidak ada sisa state antar role.
2. **Helper Slice Deterministik (dalam modul `src/lib/client/app-data-patchers.ts`):**
   - `upsertById<K extends BootstrapCollectionKey>(key: K, item: ..., prepend = false)`
   - `removeById<K extends BootstrapCollectionKey>(key: K, id: string)`
   - `patchById<K extends BootstrapCollectionKey>(key: K, id: string, partial: ...)`
   - `refreshMeOnly(): Promise<void>` — hanya memanggil `/api/v1/me/bootstrap` (tanpa menembak `/api/v1/public/bootstrap`) dan me-merge ke slice publik yang sudah ada di state, khusus untuk perubahan izin/jabatan/kabinet.
   - Client-side normalizers di `src/lib/client/app-data-patchers.ts` memetakan payload mentah dari route backend ke tipe `BootstrapPayload` (`FundRequest`, `FinanceTransaction`, `CorrespondenceRequest`, `Project`, `AppEvent`, `EventTicketType`, dll.).
3. **`runOptimisticMutation<T>(opts)`:**
   - Menyimpan snapshot `BootstrapPayload` sebelumnya.
   - Menjalankan `applyOptimistic(prev)` langsung sebelum `request()` agar UI berubah seketika (`0 ms` persepsi user).
   - Menjalankan `await request()`.
   - Jika gagal: otomatis rollback ke snapshot sebelumnya (atau menerapkan patch balik yang aman jika ada mutasi paralel) dan melempar error ke UI untuk menampilkan alert.
   - Jika sukses dan `applyConfirmed(prev, result)` tersedia: menyelaraskan ID sementara (mis. `temp-...`) dengan record asli dari server (termasuk `created_at`, `id` UUID, dan `url` R2).

### 4.2 Matriks Kebijakan Eksekusi CRUD per Jenis Operasi

| Kategori Operasi | Strategi UI | Contoh Fitur | Sinkronisasi Server |
| :--- | :--- | :--- | :--- |
| **A. Ringan & Mudah Dibatalkan (Optimistic)** | Update UI seketika (`runOptimisticMutation`) + rollback bila gagal | Task Board (`project_tasks` create/move/delete), Catatan Pleno (`pleno_notes`), Catatan Progres (`project_progress_notes`), Kalender event non-publik, Tandai notifikasi terbaca, Preferensi akun (`notif_*`, profil non-identitas), Edit status Feedback | ID sementara diganti payload server; jika error tampil pesan error & state kembali ke semula |
| **B. CRUD Standar & Upload R2 (Targeted Server Patch)** | Tombol loading singkat -> setelah respons `2xx`, langsung `upsertById` / `removeById` tanpa `refresh()` | Bidang, Kompartemen, Master Jabatan, Edit Profil Kader, Bisnis Saya, Artikel CMS, Prestasi CMS, Media Assets, Paket Medpart, Dokumen Organisasi, Mitra Perusahaan, Roster Proker, Event & Ticket Types | Memakai objek lengkap dari respons `POST`/`PATCH` (termasuk URL R2 yang telah di-resolve server) |
| **C. Transaksi Kritis & Approval (Strict Server-Confirmed + Targeted Patch)** | Wajib tunggu `2xx` sebelum sukses -> patch entity + slice terkait | Pengajuan/Approval/Pencairan/Settle RAB (`fundRequests` + `transactions`), Review Surat (`correspondenceRequests`), Review LPJ (`lpjReports`), Verifikasi Pembayaran Tiket & Medpart (`reservations` + `issuedTickets` + `ticketTypes`), Check-in QR (`issuedTickets`), Tutup Proker (`archived`), Verifikasi Kader (`users` + `cadreRegistry`) | Mengembalikan entity yang berubah beserta secondary business record secara aditif tanpa mengubah kontrak test existing |
| **D. Mutasi Hak Akses, Kabinet & Bulk Impor (Scoped Sync)** | Tunggu `2xx` -> patch lokal + panggil refresh terbatas (`refreshMeOnly()` atau endpoint modul) | Penunjukan/Pencabutan `cabinet_assignments`, Penugasan `project_managers`, Konfigurasi 7 Layanan Khusus & Policy, `archive` kabinet, Impor Excel NIM Kader, Login/Logout | `refreshMeOnly()` menyinkronkan `ServerPermissions` tanpa mengambil ulang bootstrap publik, atau fetch endpoint spesifik (mis. `/api/v1/cadres/registry`) |

### 4.3 Penyelarasan Respons API Mutasi & Event `hipmi:api-mutation`

1. **`apiFetch` (`src/lib/client/api.ts`):**
   - Menambahkan opsi opsional `skipGlobalMutationEvent?: boolean` pada `ApiFetchInit` agar pemanggil yang sudah mem-patch state secara lokal tidak memicu invalidasi global `hipmi:api-mutation` yang tidak diperlukan.
   - Mempertahankan timing `performance.measure("hipmi-api:...")` untuk observability.
2. **Kontrak Respons Endpoint Mutasi & Normalisasi Client (Backward-Compatible):**
   - Seluruh key respons yang sudah ada pada `/api/v1/**` dipertahankan agar 25 file test server existing (`357` test) tetap kompatibel 100%.
   - Normalisasi perbedaan nama kolom DB vs tipe UI (mis. `is_active` → `active`, `tx_date` → `date`, child arrays seperti `fund_request_items`/`tranches`/`checklists`) dilakukan di client normalizer `src/lib/client/app-data-patchers.ts`.
   - Untuk endpoint yang mengubah key aset publik R2 (`poster_key`, `cover_key`, `qris_image_key`, `logo_key`, `photo_key`, `image_key`, `icon_key`) atau memicu efek samping bisnis sekunder (`disburse_tranche` → `finance_transactions`; `cadres/[id]/verify|reject` → `cadre_registry`; `payments/[resId]/verify` → `ticket_type` & `reservation` lengkap), backend menambahkan field terkait secara **aditif** (`*_url`, `transaction`, `cadre_registry`, `ticket_type`) pada objek `data` yang dikembalikan.
   - Untuk endpoint `DELETE`, pastikan mengembalikan `{ deleted: true, id }` (jika belum) agar UI cukup memanggil `removeById(key, id)`.

### 4.4 Perampingan Jalur Backend (`bootstrap.ts` & `logging.ts`)

1. **Pembatasan Aman Query Historis di `buildAuthenticatedBootstrapPayload` (`src/lib/server/bootstrap.ts`):**
   - `activity_logs` dan `audit_logs` saat ini sudah memakai `.limit(200)`. Di Gelombang 4, batas tersebut diperketat menjadi `.limit(100)` (histori lengkap tetap tersedia via `/api/v1/admin/audit`), serta menambahkan `.limit(100)` pada query `notifications`.
   - Data transaksional/agregat (`finance_transactions`, `issued_tickets`, `reservations`) dan `articles.body` **tetap utuh** tanpa pemotongan sepihak karena halaman laporan/keuangan & pembaca artikel membacanya langsung untuk kalkulasi agregat.
2. **Menjaga `resolveServerPermissions` Tetap Ringkas:**
   - `resolveServerPermissions` di `src/lib/server/permissions.ts` sudah mendukung RPC `get_permission_context` dengan fallback 6 query paralel. Tidak perlu penambahan query baru di jalur `requireAuth()`.
3. **Logging Audit vs Aktivitas & Feed Sekunder:**
   - `recordAuditLog` tetap `await` sesuai aturan integritas audit pada operasi wajib. Untuk operasi yang mencatat keduanya (`recordAuditLog` + `recordActivityLog`), jalankan dengan `Promise.all` agar tidak menambah 2 round-trip berurutan.
   - Mutasi tidak wajib mengembalikan baris `auditLogs` / `activityLogs` baru secara sinkron; tab Audit/Riwayat mengambil data saat tab dibuka atau via `/api/v1/admin/audit`.

### 4.5 Keputusan Arsitektur Hasil Builder Check (Authoritative Calls)

Ringkasan keputusan teknis yang dikunci untuk perencana & implementer:
1. **Batas Opsi A1 vs Opsi B pada Tiket:** Rute antrean & reservasi (`queue`, `reservations`, `reserve_event_ticket`, PDF/email tiket) tidak disentuh. `pendaftaran/[id]/bayar/page.tsx` dan `organization/events/**` (`payments`, `scanner`, `ticket-types`) hanya menghilangkan blocking `await refresh()` via local patching / scoped fetch tanpa mengubah logika atomik reservasi.
2. **Isolasi `publicCacheRef`:** `patchPayload` tidak pernah memodifikasi isi `publicCacheRef.current` secara langsung agar item `draft` maupun field sensitif tidak bocor ke cache publik; cache publik di-clear (`null`) bila mutasi mengubah slice publik.
3. **Normalisasi Client + Field Aditif Server:** Kontrak JSON endpoint mutasi tetap kompatibel ke belakang; mapping bentuk DB → UI dipusatkan di `src/lib/client/app-data-patchers.ts`, dengan tambahan URL aset R2 & record bisnis sekunder secara aditif dari backend.
4. **Prioritas Efek Samping Multi-Slice:** Efek samping bisnis (`transactions` saat pencairan dana, `cadre_registry` saat verifikasi kader, `ticket_type`/kuota saat verifikasi pembayaran tiket, `managers` & `roster` saat penugasan) dipatch langsung lintas slice; feed log/audit (`activityLogs`, `auditLogs`, `notifications`) tidak membebani respons mutasi.
5. **Ruang Lingkup Trimming `bootstrap.ts`:** Hanya mengetatkan `.limit(100)` pada `activity_logs`, `audit_logs`, dan `notifications` (tidak memotong `finance_transactions`, `issued_tickets`, atau `articles.body` agar agregat keuangan & detail konten tidak rusak).

### 4.6 Pembagian Gelombang Implementasi (Rollout Waves)

Untuk menjaga perubahan tetap terstruktur dan mudah diuji pada **123 titik `refresh()`**:

- **Gelombang 1 — Infrastruktur Inti & Pilot Halaman Terberat:**
  - `src/lib/client/app-data-patchers.ts`, `src/lib/client/app-data.tsx`, `src/lib/client/api.ts`.
  - Pilot pada 2 file dengan pemanggilan `refresh()` terbanyak + 1 workspace:
    - `src/app/workspace/projects/[projectId]/page.tsx` + `team/page.tsx`, `progress/page.tsx`, `closure/page.tsx`
    - `src/app/admin/cabinets/[cabinetId]/structure/page.tsx`
    - `src/components/layout/dashboard-topbar.tsx` & `public-navbar.tsx` (mark read / auth actions)
- **Gelombang 2 — Admin, Kabinet, Unit & Operasional Inti (Persuratan, Keuangan, Dokumen, LPJ):**
  - `src/app/admin/**` (`cabinets`, `users`, `permissions`, `modules`, `units`, `archive`)
  - `src/app/workspace/[workspaceId]/**`
  - `src/app/organization/correspondence/**` + `components/organization/letter-modals.tsx`
  - `src/app/organization/finance/**` + `components/organization/finance-modals.tsx`
  - `src/app/organization/documents/**` & `src/app/organization/lpj/**`
- **Gelombang 3 — Event, Direktori, CMS, Kalender & Personal/Auth:**
  - `src/app/organization/events/**` & `src/app/pendaftaran/[id]/bayar/page.tsx`
  - `src/app/organization/directory/**` (businesses, cadres, companies, partnership-history)
  - `src/app/organization/cms/**` & `src/app/kotak-suara/page.tsx` & `src/app/aktivitas/media-partner/**`
  - `src/app/calendar/**`, `src/app/organization/calendar/**`
  - `src/app/personal/**` (`profil`, `keanggotaan`, `keamanan`, `business-form-modal`), `src/app/notifications/page.tsx`, `src/app/(auth)/**`
- **Gelombang 4 — Optimasi Bootstrap & Verifikasi Menyeluruh:**
  - Pembatasan query historis pada `src/lib/server/bootstrap.ts` + eksekusi paralel log di route yang memanggil `recordAuditLog` + `recordActivityLog`.
  - Audit akhir menggunakan `Select-String` untuk memastikan tidak ada `refresh()` yang tersisa pada operasi CRUD satuan (hanya tersisa pada alur sah seperti login/logout/verifikasi/cabinet-switch atau tombol reload manual).
  - Menjalankan seluruh test suite (`npx vitest run`) + build produksi (`npm run build`) + unit test khusus `app-data-patchers` dan optimistic rollback.

---

## 5. Rencana Pengujian & Kriteria Selesai

1. **Unit Tests Baru (`tests/client/app-data-patchers.test.ts` atau `tests/server/...`):**
   - Verifikasi `upsertById`, `removeById`, `patchById`, `mergePublicAndMeBootstrap` setelah patch, serta mekanisme rollback pada `runOptimisticMutation` saat API mengembalikan error.
2. **Verifikasi Backend & Route:**
   - Memastikan setiap perubahan respons `/api/v1/**` tetap sesuai kontrak `{ ok: true, data }` dan seluruh 25 file test server existing (`npx vitest run`) tetap lulus 100%.
3. **Audit Kode & Build:**
   - `npm run build` lulus tanpa error TypeScript.
   - Pengurangan signifikan jumlah panggilan `refresh()` di seluruh `src/**` (dari 123 menjadi hanya titik sinkronisasi penuh yang sah seperti auth & archive kabinet).
