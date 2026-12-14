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
- Sistem antrean waiting room tiket (Opsi B) tidak diubah pada pekerjaan ini (tetap menjaga perubahan yang sudah ada tetap lulus test).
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

1. **`patchPayload(updater: (prev: BootstrapPayload) => BootstrapPayload): void`**
   - Memperbarui `data` via `setData(updater)` secara sinkron.
   - Sekaligus menyinkronkan `publicCacheRef.current` pada slice publik (`cabinets`, `leadershipProfiles`, `fields`, `compartments`, `projects`, `projectProgressNotes`, `calendarEvents`, `events`, `ticketTypes`, `articles`, `businesses`, `achievements`, `medpartPackages`, `cmsSettings`) jika `publicCacheRef.current` ada, atau meng-invalidate hanya jika mutasi berdampak lintas struktur kompleks.
   - Catatan penting: helper mutasi `patchPayload` TIDAK menaikkan `publicVersionRef` untuk mencegah pemanggilan ulang `/api/v1/public/bootstrap` yang tidak perlu ketika client sudah memiliki data terbaru; `apiFetch` tetap mengirim event hanya bila dibutuhkan, atau `AppDataProvider` mengizinkan opsi `{ skipGlobalInvalidation: true }` ketika caller menangani patching state secara lokal.
2. **Helper Slice Deterministik (dalam modul `src/lib/client/app-data-patchers.ts`):**
   - `upsertById<K extends BootstrapCollectionKey>(key: K, item: ..., prepend = false)`
   - `removeById<K extends BootstrapCollectionKey>(key: K, id: string)`
   - `patchById<K extends BootstrapCollectionKey>(key: K, id: string, partial: ...)`
   - `refreshMeOnly(): Promise<void>` — hanya memanggil `/api/v1/me/bootstrap` (tanpa `/api/v1/public/bootstrap`) untuk kasus khusus perubahan izin/jabatan/kabinet.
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
| **C. Transaksi Kritis & Approval (Strict Server-Confirmed + Targeted Patch)** | Wajib tunggu `2xx` sebelum sukses -> patch entity + slice terkait | Pengajuan/Approval/Pencairan/Settle RAB (`fundRequests`, `transactions`), Review Surat (`correspondenceRequests`), Review LPJ (`lpjReports`), Verifikasi Pembayaran Tiket & Medpart, Check-in QR, Tutup Proker (`archived`), Verifikasi Kader (`verified` + e-KTA) | Mengembalikan entity yang berubah + (jika terkait) objek anak/ringkasan |
| **D. Mutasi Hak Akses, Kabinet & Bulk Impor (Scoped Sync)** | Tunggu `2xx` -> patch lokal + panggil refresh terbatas (`refreshMeOnly()` atau endpoint modul) | Penunjukan/Pencabutan `cabinet_assignments`, Penugasan `project_managers`, Konfigurasi 7 Layanan Khusus & Policy, `archive` kabinet, Impor Excel NIM Kader, Login/Logout | `refreshMeOnly()` menyinkronkan `ServerPermissions` tanpa mengambil ulang bootstrap publik, atau fetch endpoint spesifik (mis. `/api/v1/cadres/registry`) |

### 4.3 Penyelarasan Respons API Mutasi & Event `hipmi:api-mutation`

1. **`apiFetch` (`src/lib/client/api.ts`):**
   - Menambahkan opsi opsional `skipGlobalMutationEvent?: boolean` pada `ApiFetchInit` (atau membiarkan mutasi lokal menyinkronkan `publicCacheRef` agar tidak memicu refetch `public/bootstrap` selama 20 detik ke depan jika tidak diperlukan).
   - Mempertahankan timing `performance.measure("hipmi-api:...")` untuk observability.
2. **Audit Bentuk Respons Endpoint Mutasi (`/api/v1/**`):**
   - Memastikan endpoint yang saat ini hanya mengembalikan `{ ok: true }` atau subset parsial ikut mengembalikan objek yang siap di-map ke `BootstrapPayload` (contoh: `events`, `ticket_types`, `correspondence`, `fund_requests`, `transactions`, `cabinet_assignments`, `cadre_registry`, `users`, `articles`, `achievements`, `businesses`, `companies`, `documents`, `lpj`).
   - Untuk endpoint `DELETE`, pastikan mengembalikan `{ deleted: true, id }` (atau serupa) agar UI cukup memanggil `removeById(key, id)`.

### 4.4 Perampingan Jalur Backend (`bootstrap.ts` & `logging.ts`)

1. **Pembatasan & Proyeksi Query di `buildAuthenticatedBootstrapPayload` (`src/lib/server/bootstrap.ts`):**
   - Menambahkan batas `.limit(...)` yang wajar pada log historis (`activity_logs`, `audit_logs`) agar payload tidak membengkak seiring waktu, sementara histori lengkap tetap diakses lewat endpoint log masing-masing (`/api/v1/admin/audit`).
   - Memastikan query tidak menarik kolom besar yang belum dipakai di ringkasan list bila tidak diperlukan (`body` artikel di `me/bootstrap` sudah cukup bila ringkas, atau tetap dipertahankan bila editor artikel membutuhkannya secara langsung).
2. **Menjaga `resolveServerPermissions` Tetap Ringkas:**
   - `resolveServerPermissions` di `src/lib/server/permissions.ts` sudah mendukung RPC `get_permission_context` dengan fallback 6 query paralel. Tidak perlu penambahan query baru di jalur `requireAuth()`.
3. **Logging Audit vs Aktivitas:**
   - `recordAuditLog` tetap `await` sesuai aturan integritas audit pada operasi wajib. Untuk operasi yang mencatat keduanya (`recordAuditLog` + `recordActivityLog`), jalankan dengan `Promise.all` agar tidak menambah 2 round-trip berurutan.

### 4.5 Pembagian Gelombang Implementasi (Rollout Waves)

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
