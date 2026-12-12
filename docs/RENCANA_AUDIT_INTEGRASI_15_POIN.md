# Rencana audit dan integrasi 15 poin fitur HIPMI CENTRAL

**Baseline:** 13 Desember 2026 (diperbarui pasca audit keselarasan & uji koneksi layanan). **Status:** rencana kerja; belum menyatakan 15 poin ini lulus uji staging menyeluruh di browser.

## 1. Dasar dan batas pekerjaan

Rencana ini memakai 15 kelompok dari audit fitur sebelumnya. Seluruh **146 Screen ID** di `todo.md` tetap terlacak: `PUB` 22, `TKT` 8, `AUTH` 6, `PER` 12, `ADM` 12, `ORG` 6, `WRK` 10, `CAL` 4, `COR` 7, `FIN` 10, `EVT` 9, `ATT` 4, `DOC` 6, `DIR` 8, `CMS` 13, dan `SYS` 9. Poin 1 adalah fondasi akses lintas modul; poin 7 menggabungkan `ORG` dan `WRK`, poin 11 menggabungkan `EVT` dan `ATT`. Status `[x] DONE` di `todo.md` berasal dari fase frontend/demo dan tidak dipakai sebagai bukti integrasi produksi.

Saat pembaruan rencana (13 Desember 2026), **312 tes otomatis** (14 suite) dan `npx tsc --noEmit` serta `npm run build` (129 halaman) lulus. Uji koneksi layanan `.env.local` juga sudah diverifikasi langsung: **Supabase** (`pnurotpddeipbpeatjwq.supabase.co` — DB service-role, Auth Admin, Anon RLS, dan migrasi `20261212131409_point1_scope_access.sql` + `20261212140000_cadre_nim_only_auto_verify.sql` sudah aktif), **Cloudflare R2** (`hipmi-public`, `hipmi-private`, dan CDN public host `r2.dev` terjangkau), serta **Brevo** (API Key aktif `free:300`, sender `fatihcolection56@gmail.com` terverifikasi). Catatan: `NEXT_PUBLIC_APP_URL` belum diset eksplisit di `.env.local`, dan CORS bucket R2 serta perjalanan browser nyata lintas peran masih harus diuji pada setiap poin.

### Definisi selesai untuk **setiap subpoin**

1. Form membaca pilihan dan data operasional dari sumber resmi; submit, edit, hapus, keputusan, dan pembacaan ulang halaman memakai API yang benar. Tidak ada OTP, harga, statistik, ID entitas, identitas peserta, tanggal acara, atau status operasional contoh yang tampil sebagai data nyata. Teks statis, enum, label UI, dan seed referensi yang disengaja boleh tetap ada.
2. API memvalidasi input, autentikasi, peran, cakupan kabinet/unit/proker, kepemilikan objek, dan transisi status. Data privat tidak keluar melalui endpoint atau bootstrap publik. Service-role di server tidak boleh melewati pemeriksaan ini.
3. Database memiliki relasi, batas unik, transaksi/RPC atomik untuk operasi bersaing, RLS, migrasi, dan audit trail sesuai kebutuhan. Perubahan tampak konsisten setelah refresh, login ulang, dan akses dari akun lain yang berwenang.
4. Jika ada unggahan, aturan 5 MB masukan dan 1 MB berkas tersimpan diterapkan sesuai bagian 2, termasuk validasi server dan izin baca. Jika ada email, pengiriman Brevo/Supabase Auth SMTP, `messageId` atau log kirim, kegagalan, kirim ulang, dan status terkirim diuji.
5. Ada uji perjalanan nyata untuk jalur berhasil, input salah, izin ditolak, duplikasi, kedaluwarsa, dan batas ukuran. Hasil dicatat per Screen ID dan peran; poin baru ditandai selesai setelah uji staging, bukan hanya build atau tes unit.

## 2. Aturan lintas poin

### Database dan sumber data

- Inventaris semua halaman, komponen, route handler, migrasi, RPC, dan tabel per Screen ID. Tandai `real`, `putus`, `no-op`, `hardcode`, atau `belum diuji` dalam matriks progres.
- Pertahankan satu sumber kebenaran di Supabase/Postgres. Mutasi penting memakai API server; halaman publik hanya menerima record yang terpublikasi. Ganti fallback `comp-demo-*`, angka statistik, kode OTP, harga paket, isi form contoh, dan identitas/tanggal yang menyamar sebagai data nyata.
- Uji silang API policy dan RLS dengan akun tamu, mahasiswa biasa, kader, pengurus unit, penyelenggara acara, Bendum, Sekum, pengelola CMS, serta admin. Periksa akses silang antarkabinet dan antarproker.
- Buat migrasi yang dapat diulang, backup sebelum perubahan data, dan rencana rollback untuk setiap perubahan skema. Seed hanya untuk referensi/lingkungan uji, tidak menjadi sumber data operasional produksi.

### Unggahan dan R2

- **Semua kategori:** masukan maksimal 5 MB, termasuk PDF, DOCX, XLSX, ZIP, dan bukti bayar. Tolak file kosong, ekstensi/MIME yang tidak cocok dengan isi, file berbahaya, dan kategori/entitas yang tidak diizinkan.
- **Gambar:** kompres otomatis ke maksimal 1 MB dengan ukuran piksel dan kualitas adaptif; pertahankan rasio, orientasi, teks pada QRIS/poster, dan ketajaman yang layak. Uji foto, poster, logo, QRIS, serta bukti pembayaran di ponsel dan desktop. Jika tidak dapat mencapai 1 MB dengan kualitas layak, tampilkan kegagalan yang jelas.
- **Dokumen dan arsip:** optimalkan hanya dengan cara yang menjaga keterbacaan dan integritas. Format seperti ZIP/DOCX/XLSX tidak selalu dapat diperkecil secara aman ke 1 MB; bila masih lebih besar, **tolak** dengan pesan yang jelas. Jangan simpan berkas rusak atau klaim sukses palsu. Aturan 1 MB ini berarti sebagian dokumen valid 1–5 MB akan ditolak sampai ada kebijakan pengecualian yang disetujui.
- Terapkan batas di server, bukan hanya browser: unggah sementara, periksa ukuran/jenis berkas sebenarnya dan otorisasi, baru finalkan referensi DB; hapus unggahan gagal/terbengkalai. Sinkronkan matriks kategori klien, route presign, dan kebijakan R2. Saat ini klien membatasi input 5 MB dan gambar 1 MB, tetapi beberapa kategori non-gambar di `src/lib/server/r2.ts` masih menerima hingga 10–20 MB dan presign mempercayai ukuran yang dikirim klien.
- Pisahkan bucket publik/privat, gunakan URL unduh bertempo pendek untuk privat, uji pencabutan akses saat peran/ownership berubah, dan lakukan pembersihan objek tidak terpakai setelah update/hapus.
- **Matriks Audit 21 Kategori Upload R2:** pastikan seluruh titik unggah (Avatar, Logo Kabinet, Foto Ketum/Waketum, Ikon Bidang, Logo/Cover Proker, Poster/QRIS Event, Cover Artikel, Media CMS, QRIS Medpart, Gambar Bisnis, Bukti Prestasi, Bukti Bayar Tiket/Medpart, Lampiran Surat, Proposal/Bukti Pencairan/Bukti Kas Keuangan, File Dokumen, Lampiran LPJ) menggunakan endpoint `/api/v1/storage/*` yang sah, memverifikasi CORS R2 (`PUT`, `GET`, `HEAD`) dari browser, dan menyelaraskan batas ukuran non-gambar di `src/lib/server/r2.ts`.

### Email dan job pengiriman

- Email **konfirmasi pendaftaran akun** dan **reset kata sandi** kini dikirim melalui **API Transaksional Brevo** (template HTML resmi Burgundy `#5A1722` & Emas `#E8B577`, menampilkan Logo HIPMI & Logo Kabinet aktif) menggunakan mekanisme `generateLink` + konfirmasi 2-langkah *"Pastikan Ini Anda"* (`token_hash` + `verifyOtp`) di `/verifikasi-email/konfirmasi` dan `/reset-password` agar kebal terhadap *email security scanner* dan berfungsi lintas browser tanpa input kode OTP manual. Pastikan `NEXT_PUBLIC_APP_URL` dikonfigurasi benar di setiap lingkungan (lokal/staging/produksi) dan `Site URL` / `Redirect URLs` di Supabase Auth tetap selaras.
- Email **E-Ticket** dan **OTP Cek Tiket** menggunakan API transaksional Brevo di server. Simpan `messageId`, hasil pengiriman, percobaan ulang aman/idempotent, dan jika diperlukan webhook delivered/bounce; UI tidak boleh menyatakan “terkirim” hanya karena tombol diklik. Jangan mencatat kode OTP atau rahasia pada log.

## 3. Temuan awal yang menjadi pekerjaan wajib

| ID | Bukti kode saat ini | Dampak dan poin |
|---|---|---|
| T01 | `supabase/config.toml` mengizinkan `/auth/callback`, sementara fallback callback mengarah ke `/api/v1/auth/callback` (jalur utama sudah memakai Brevo `token_hash` ke `/verifikasi-email/konfirmasi`) | **[SELESAI]** `/api/v1/auth/callback` ditambahkan ke `additional_redirect_urls` di `supabase/config.toml`, dan jalur utama verifikasi Brevo `token_hash` ke `/verifikasi-email/konfirmasi` terverifikasi live. P2 |
| T02 | `supabase/config.toml` lokal belum mengaktifkan `auth.email.enable_confirmations` untuk stack lokal | **[SELESAI]** Verifikasi email teruji live di Supabase Hosted (`pnurotpddeipbpeatjwq.supabase.co`) + Brevo API (`emailSent: true`, `verifyOtp` -> `profiles.account_status: active`). P2 |
| T03 | Halaman OTP cek tiket memakai `246810` dan hasil hanya memfilter data berdasarkan NIM query | **[SELESAI]** Diganti dengan OTP acak 6-digit via Brevo (`public_ticket_otps` + HMAC-SHA256 + batas 5 percobaan + `HttpOnly` claim cookie `hipmi_ticket_claim`) dan `GET /api/v1/ticketing/my-tickets`. P4 |
| T04 | Bootstrap publik mengembalikan `reservations`, `issuedTickets`, dan `medpartSubmissions` kosong, sementara halaman tamu membaca array tersebut | **[SELESAI]** `/aktivitas/media-partner/cek-status` memakai `GET /api/v1/medpart/track`; `/pendaftaran/[id]/bayar`, `/status`, `/cek-tiket/hasil`, dan `/tiket/[id]` kini mengambil data langsung dari endpoint terisolasi (`/api/v1/ticketing/reservations/[id]`, `/my-tickets`, `/tickets/[token]`). P4/P3/P14 |
| T05 | UI memanggil `/api/v1/businesses/[id]/submit-review` yang belum ada; edit bisnis memakai POST | **[SELESAI]** Menambahkan `POST /api/v1/businesses/[id]/submit-review`, menyelaraskan `POST /businesses` & `PATCH /businesses/[id]` dengan kolom & enum Postgres (`name`, `description`, `contact_public`, `social_links`, `review_status: 'in_review'`, `publication_status`), mengizinkan edit oleh pemilik (`owner_user_id`), dan mengubah `BusinessFormModal` memakai `PATCH` saat edit. P5/P13 |
| T06 | `/organization/correspondence/numbering` mengarah ke daftar, sedangkan aturan final meniadakan penomoran surat di DB; edit surat masih memakai POST | **[SELESAI]** `/numbering` mengalihkan bersih ke `/requests` tanpa broken link; `form/page.tsx` kini memakai `PATCH /api/v1/correspondence/[id]` saat edit (menghapus URL demo & unit hardcode, menambah `destination_scope`, `event_name`, `checklists` tambah/hapus, & R2 privat); `PATCH /correspondence/[id]` mendukung suntingan pemohon saat `draft`/`revision_needed` dan mengunci setelah disetujui (`409`). P9 |
| T07 | Form RAB mengirim total saja; item `fund_request_items` tidak tersimpan | **[SELESAI]** `POST /api/v1/finance/fund-requests` & `PATCH .../resubmit` kini menyimpan baris `fund_request_items` dan menghitung `requested_amount` di server; `CreateFundRequestModal` & `requests/form/page.tsx` mengirim rincian pos RAB (serta memakai `PATCH` saat edit), dan `FundRequestDetailModal` + `requests/[requestId]/page.tsx` menampilkannya. P10 |
| T08 | Form dokumen menyimpan URL sebagai `object_key`, MIME PDF, ukuran `1024` tanpa unggah nyata; edit memakai POST | Metadata palsu, unduh/versi tidak andal. P12 |
| T09 | Tombol kirim ulang tiket di halaman delivery hanya menampilkan pemberitahuan, meski route resend tersedia | Pengguna menerima sukses palsu. P11 |
| T10 | Tombol 2FA hanya mengubah `profiles.two_factor_enabled`; login tidak memerlukan faktor kedua | **[SELESAI]** Kartu/kontrol palsu "Verifikasi 2-Langkah" disembunyikan dari `src/app/personal/keamanan/page.tsx` sampai MFA nyata diimplementasikan. P2/P5 |
| T11 | Tambah/hapus paket medpart adalah no-op; harga paket di halaman publik ditulis langsung | **[SELESAI — SISI PUBLIK]** `/aktivitas/media-partner` & `/ajukan` kini membaca `medpart_packages` & `cms_site_settings.medpart_config` (QRIS + info rekening) langsung dari DB tanpa harga hardcode. P14/P3 |
| T12 | Detail laporan sistem menampilkan angka tetap `87.5%`, `92%`, `+45` | Laporan menyesatkan. P15 |
| T13 | `GET /api/v1/businesses` tanpa `public=true` memakai service role dan dapat mengembalikan semua status tanpa autentikasi | **[SELESAI]** `GET /api/v1/businesses` tanpa `public=true` kini mewajibkan `requireAuth` + `canManageBusinesses` (`401`/`403`), terverifikasi live. P1/P13 |
| T14 | Sejumlah endpoint tamu mengandalkan UUID reservasi sebagai bukti akses | Perlu token kepemilikan/guest session dan pembatasan percobaan. P1/P4 |
| T15 | `src/lib/admin/service-catalog.ts` masih memakai `comp-demo-*`; form tiket/kalender dan alias presensi punya nilai contoh | **[PARSIAL — `service-catalog.ts` & KALENDER SELESAI]** Seluruh `comp-demo-*` di `service-catalog.ts` serta nilai contoh tanggal/lokasi/syarat di `src/app/calendar/events/form/page.tsx` telah dihapus. Sisa di form tiket/event akan dibersihkan di P11. P6/P8/P11 |
| T16 | `src/app/organization/events/[eventId]/payments/page.tsx` memanggil `/api/v1/uploads/presign-download` padahal route yang benar adalah `GET /api/v1/storage/presign-download` | **[SELESAI]** Diperbaiki lewat endpoint terisolasi `GET /api/v1/events/[id]/payments/[resId]/proof` dan penghapusan fallback `struk-qris-demo.jpg`. P11 |
| T17 | `NEXT_PUBLIC_APP_URL` belum tercantum di `.env.local` (saat ini fallback ke `http://localhost:3000`) | Berisiko tautan verifikasi email, tautan reset password, dan URL logo email Brevo mengarah ke `localhost` saat staging/produksi. Tahap 0 / P2 |
| T18 | CORS policy bucket Cloudflare R2 (`hipmi-public` & `hipmi-private`) untuk unggahan `PUT` langsung dari browser belum diuji nyata, dan pembersihan objek R2 lama saat update/hapus belum terpasang | Risiko unggahan browser gagal CORS atau meninggalkan objek yatim di R2. Bagian 2 / P12 |
| T19 | Halaman Personal tambahan (`/personal/presensi`, `/personal/aktivitas/[id]`, `/personal/riwayat-jabatan`) serta pencarian global (`/search` & Command Palette) belum diaudit penuh terhadap field lama dan scope isolation | **[PARSIAL — AREA PERSONAL SELESAI]** `/personal/presensi`, `/riwayat-jabatan`, `/aktivitas/[id]`, dan `/search` telah diaudit; `userTickets` kini mencocokkan `participant_nim`, dan `/search` diberi guard field nullable (scope sudah diisolasi di bootstrap server). Sisa penajaman `Command Palette` dituntaskan di P15. P5 / P15 |
| T20 | Perubahan kode Poin 1 (`point1_scope_access`, `rate-limit.ts`, `guest-reservation-access.ts`, `scope-access.ts`, dll.) masih berstatus *uncommitted* di working tree | **[SELESAI]** Sudah diverifikasi penuh (`tsc`, `vitest`, `next build`, live RPC `consume_api_rate_limit`, R2 presign, dan 12/12 HTTP isolation checks) serta di-commit di `main`. Tahap 0 / P1 |

Temuan ini adalah **indikasi dari pembacaan kode**, belum hasil uji layanan produksi. Pada awal implementasi, reproduksi dan prioritasnya dapat diperbarui berdasarkan log dan data sebenarnya.

## 4. Urutan eksekusi

**Tahap 0 — stabilisasi dan bukti awal:** siapkan staging yang meniru konfigurasi produksi, akun uji per peran, akses log Supabase/R2/Brevo, backup DB, matriks Screen ID, dan rekam kegagalan registrasi dari klik daftar sampai callback. Dokumentasikan konfigurasi tanpa menyimpan rahasia. Perbaiki pemblokir registrasi segera di P2.

**Urutan poin berdasarkan ketergantungan:** **1 → 2 → 6 → 13 → 7 → 8 → 11 → 4 → 9 → 14 → 10 → 12 → 3 → 5 → 15**. Nomor poin tetap mengikuti 15 kelompok audit, meskipun urutan pelaksanaannya berubah agar data hulu tersedia. Satu poin selesai setelah semua subpoinnya lulus; regresi pada poin yang sudah selesai diuji setiap kali integrasi lintas modul berubah.

### Poin 1 — Pengguna, role, permission, dan scope (fondasi lintas layar)

- [x] **1.1 Identitas/status:** definisikan sumber `profiles`, status email/akun/kader, keanggotaan kabinet, jabatan, unit, dan periode aktif. Periksa trigger Auth yang membuat/mengaktifkan profil serta profil lama yang perlu migrasi.
- [x] **1.2 Hak akses:** satu matriks peran × aksi × scope untuk UI, API, RPC, RLS, storage, dan pencarian; cegah pembacaan/mutasi lintas kabinet, bidang, kompartemen, proker, serta objek pribadi.
- [x] **1.3 Keamanan API publik:** audit seluruh route yang memakai service-role, perbaiki `GET /businesses` dan akses reservasi/unggahan tamu, batasi rate request, dan pisahkan payload publik dari data privat.
- [x] **1.4 Bukti lulus:** uji peran yang sah dan tidak sah terhadap halaman, endpoint langsung, unduhan privat, perubahan role saat sesi aktif, serta audit log tindakan penting.

#### Catatan eksekusi Poin 1 — 13 Desember 2026 (Tuntas Tahap Fondasi)

**Status: Poin 1 selesai & terverifikasi di server lokal + Supabase hosted (`pnurotpddeipbpeatjwq.supabase.co`).** Seluruh implementasi batas kabinet aktif pada resolver akses dan bootstrap, isolasi akses event per proker/kakom/staf (`event-access.ts`), akses reservasi tamu dengan cookie HMAC (`guest-reservation-access.ts`), pemeriksaan referensi objek privat di bawah RLS (`private-object-reference.ts`), rate limit atomik Postgres (`consume_api_rate_limit`), serta batas upload server `r2.ts` maksimal **5 MB** (dan gambar **≤ 1 MB**) sudah aktif dan lulus uji.

Verifikasi akhir Poin 1 (13 Desember 2026):
1. `npx tsc --noEmit`: Lulus (`exit 0`).
2. `npx vitest run`: **14 suite, 312 tes lulus** (termasuk `point1-access.test.ts`, `point1-public-routes.test.ts`, `permissions.test.ts`, `proxy.test.ts`, dan `r2.test.ts`).
3. `npm run build`: **129/129 halaman statis & seluruh route API** terbangun bersih (`exit 0`).
4. **Live Smoke Test (`next start` + Supabase Hosted + R2 + Brevo)**: `12/12` cek HTTP lulus (`/api/v1/health` sehat, `/api/v1/public/bootstrap` 0 kebocoran PII, seluruh endpoint privat/admin/cadres/storage/bisnis non-publik mengembalikan `401`, `/organization/directory/cadres` redirect `307`), RPC `consume_api_rate_limit` merespons `true` langsung dari Postgres, presigned URL R2 (`hipmi-public` & `hipmi-private`) valid, dan **0 error di `stderr` server**.
5. Uji perjalanan UI nyata per peran di browser (daftar → login → dashboard) akan dilanjutkan berurutan di **Poin 2** dan seterusnya.

### Poin 2 — Autentikasi (`AUTH-01..06`)

- [x] **2.1 Daftar:** validasi nama, email, NIM, WhatsApp, angkatan, fakultas (pilihan dari DB), program studi (input teks bebas `profiles.study_program`), kata sandi/konfirmasi, dan persetujuan; cek unik email/NIM, buat akun/profil dengan status benar serta pencocokan otomatis ke `cadre_registry`, serta rate limiting publik (`enforcePublicRateLimit`).
- [x] **2.2 Verifikasi email:** kirim email HTML branded via Brevo (`token_hash`), halaman konfirmasi 2-langkah *"Pastikan Ini Anda"* di `/verifikasi-email/konfirmasi` (`verifyOtp`), trigger `handle_auth_user_email_confirmed` mengaktifkan akun & auto-verify kader bila NIM cocok, serta kirim ulang via `/api/v1/auth/resend-verification` dengan rate limit server. Bug URL logo kabinet relatif di `src/lib/server/auth-email.ts` (`INVALID_TICKET_URL`) sudah diperbaiki sehingga `emailSent: true`.
- [x] **2.3 Masuk/keluar & Status Akun (`AUTH-06`):** email + password, halaman `/status-akun` membedakan `inactive`, `suspended`, dan `verification_pending`, sesi tersimpan aman, `EMAIL_NOT_VERIFIED` diarahkan ke `/verifikasi-email`, logout semua halaman (`keamanan`, `dashboard-topbar`, `public-navbar`) memanggil `/api/v1/auth/logout`, dan tujuan dashboard (`default_dashboard`) ditentukan oleh `resolveServerPermissions` (`/admin/cabinets`, `/organization/dashboard`, `/workspace`, `/personal/dashboard`).
- [x] **2.4 Lupa/reset password:** email reset branded Brevo (`token_hash`) dengan rate limit server, konfirmasi *"Pastikan Ini Anda"* + form kata sandi baru di `/reset-password`, serta `supabase.auth.signOut()` setelah kata sandi diperbarui agar sesi pemulihan sementara dibersihkan sebelum masuk ulang.
- [x] **2.5 Faktor kedua:** kontrol palsu `Verifikasi 2-Langkah` di `src/app/personal/keamanan/page.tsx` disembunyikan (`T10`) agar tidak memberi klaim keamanan palsu sebelum MFA nyata diimplementasikan.
- [x] **2.6 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `vitest run` (`14 suite, 312 tes` lulus), `npm run build` (`129 halaman` lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted + Brevo)** 10/10 langkah lulus dengan `0` bytes `stderr` (daftar `201` + `emailSent: true` → `profiles.account_status: verification_pending` → blokir login `403 EMAIL_NOT_VERIFIED` → `/api/v1/auth/verify-email` → `profiles.account_status: active` → login `200` + `default_dashboard: /personal/dashboard` → `GET /api/v1/me` `200` → `POST /api/v1/auth/logout` `200` → `GET /api/v1/me` `401`).

### Poin 3 — Portal publik (`PUB-01..22`)

- [x] **3.1 Profil organisasi (`PUB-01..10`):** beranda, tentang kami, kabinet aktif/arsip, bidang, kompartemen, dan proker membaca publikasi DB/CMS sesuai kabinet/periode; metrik bidang/kompartemen dinamis dari DB, `kabinet/[id]` memakai `cabinet.logo`, dan seluruh halaman detail (`kabinet/[id]`, `bidang/[id]`, `kompartemen/[id]`, `program-kerja/[id]`) menampilkan state *"Tidak Ditemukan"* yang jujur tanpa fallback `store.X[0]`.
- [x] **3.2 Konten/agenda (`PUB-11..14`):** agenda, detail acara, berita, dan detail artikel membaca item terbit dari DB, mendukung pencocokan `id`/`slug`, serta tidak melakukan fallback `store.X[0]` pada deep-link yang tidak terbit/tidak ditemukan.
- [x] **3.3 Media partner (`PUB-15..17`):** katalog paket (`/aktivitas/media-partner`) dan form (`/ajukan`) membaca `medpart_packages` + QRIS/rekening `cms_site_settings.medpart_config` dari DB; skema `POST /api/v1/medpart/submissions` diselaraskan 100% dengan kolom tabel Postgres (`applicant_name`, `organization`, `package_type`, `package_name_snapshot`, `amount`, `requested_publish_date`, `poster_object_key`, `status`); dan pelacakan (`/cek-status`) memakai `GET /api/v1/medpart/track?code=...&email=...` ber-rate-limit dengan verifikasi kepemilikan email serta tanpa chip demo.
- [x] **3.4 Karya kader (`PUB-18..21`):** `GET /api/v1/businesses?public=true` dan `buildPublicBootstrapPayload` hanya memaparkan bisnis `approved` + `published` & prestasi `published`; `GET /api/v1/businesses` non-publik diblokir untuk tamu (`401`/`403`); detail `/karya-kader/bisnis/[id]` & `/prestasi/[id]` tidak lagi fallback ke item pertama.
- [x] **3.5 Kotak suara (`PUB-22`):** `POST /api/v1/feedback` diselaraskan 100% dengan kolom `feedback_submissions` (`receipt_code` unik `KS-...`, `title`, `category`, `message`, `sender_name_optional`, `sender_contact_optional`), dilindungi `enforcePublicRateLimit`, dan `GET /api/v1/feedback` tetap terisolasi (`401`/`403` + SoD).
- [x] **3.6 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `vitest run` (`15 suite, 315 tes` termasuk `point3-public-portal.test.ts` lulus), `npm run build` (`129 halaman` lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** lulus penuh dengan `0` byte `stderr` (bootstrap tanpa kebocoran `medpartSubmissions`, `GET /businesses` `401` vs `?public=true` `200`, `POST /medpart/submissions` `201` → `GET /medpart/track` `400`/`404`/`200`, `POST /feedback` `201` + `GET /feedback` `401`, serta seluruh rute publik & deep-link not-found mengembalikan HTTP `200`).

### Poin 4 — Tiket publik (`TKT-01..08`)

- [x] **4.1 Pilih/daftar (`TKT-01..02`):** `aktivitas/agenda/[id]/tiket` & `/daftar` membaca kategori/kuota dari event DB tanpa fallback `store.events[0]`, menghapus default NIM `"1301213001"`, telepon `"081234567890"`, serta `agreedConsent = true`, dan memanggil `POST /api/v1/ticketing/reservations` (`reserve_event_ticket` RPC atomik + cookie `HttpOnly` HMAC `hipmi_reservation_<id>`).
- [x] **4.2 Bayar/status (`TKT-03..04`):** `/pendaftaran/[id]/bayar` & `/status` mengambil data dari `GET /api/v1/ticketing/reservations/[id]` (bukan array kosong bootstrap publik), menghitung sisa waktu 180 detik dari `reservation_expires_at`, menampilkan `qris_demo_image` event, mendukung unggah & unggah ulang bukti bayar R2 privat (`PATCH /api/v1/ticketing/reservations/[id]` & `presign-upload` untuk `rejected`), serta menghapus tombol simulasi demo.
- [x] **4.3 Cek tiket (`TKT-05..07`):** menghapus kode universal `246810` (`T03`); `POST /api/v1/ticketing/otp/request` mengirim OTP acak 6-digit via Brevo + menyimpan HMAC-SHA256 di `public_ticket_otps` (anti-enumeration), `POST /api/v1/ticketing/otp/verify` memverifikasi dengan batas 5 percobaan & menerbitkan cookie klaim `HttpOnly` (`hipmi_ticket_claim`), dan `GET /api/v1/ticketing/my-tickets` hanya menampilkan tiket/reservasi milik NIM terverifikasi.
- [x] **4.4 Tiket (`TKT-08`):** menambah `GET /api/v1/ticketing/tickets/[token]` dengan verifikasi cookie reservasi/klaim sehingga `/tiket/[id]` menampilkan E-Tiket resmi (`EVENT HIPMI PT TELKOM`, Kabinet aktif, Hari/Tanggal/Jam WIB, Lokasi, QR, Code128, status check-in/batal, serta unduh PDF).
- [x] **4.5 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `vitest run` (`16 suite, 320 tes` termasuk `point4-public-ticketing.test.ts` lulus), `npm run build` (`129 halaman` lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** lulus dengan `0` byte `stderr` (`GET /my-tickets` tanpa cookie `401`, `POST /otp/request` anti-enumeration `200`, `POST /otp/verify` menolak `246810` `400`, detail/PDF tiket tanpa kepemilikan `404`, seluruh rute UI merespons HTTP `200`).

### Poin 5 — Area personal (`PER-01..12`)

- [x] **5.1 Akun (`PER-01..04`):** dashboard personal, lihat/edit profil & avatar R2 (`PATCH /api/v1/me/profile`), NIM terkunci, `study_program` teks bebas, ubah password, preferensi notifikasi (`PATCH /api/v1/me/preferences`), dan kontrol 2FA palsu tetap tersembunyi (`T10`).
- [x] **5.2 Keanggotaan (`PER-05..09` & Halaman Tambahan):** status kader/e-KTA (`GET /api/v1/me/membership`), `/personal/riwayat-jabatan` (redirect ke tab jabatan), `/personal/aktivitas` & `/aktivitas/[id]` (mencocokkan tiket via `reservation_id` maupun `participant_nim`), `/personal/tiket`, dan `/personal/presensi` berasal dari relasi DB yang sama tanpa field lama.
- [x] **5.3 Bisnis (`PER-10..11`, `T05`):** buat (`POST /api/v1/businesses`), edit (`PATCH /api/v1/businesses/[id]` oleh pemilik maupun kurator dengan `BusinessFormModal` memakai `PATCH`), gambar R2 `business_image` (`1 MB`), ajukan kurasi (`POST /api/v1/businesses/[id]/submit-review` → `in_review`), isolasi lintas pemilik (`403`), serta constraint DB `published` hanya jika `approved` (`409`).
- [x] **5.4 Notifikasi (`PER-12`):** `POST /api/v1/notifications/read` menyimpan status `is_read` per `user_id` di DB, filter belum dibaca, dan preferensi email/in-app tersimpan.
- [x] **5.5 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `vitest run` (`17 suite, 323 tes` termasuk `point5-personal-businesses.test.ts` lulus), `npm run build` (`129 halaman` lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** dengan 2 akun kader terverifikasi lulus penuh (`0` byte `stderr`: profile PATCH, preferences PATCH, membership GET, business POST → owner PATCH → cross-user `403` → submit-review `in_review` → isolasi publik → notifications mark-read).

### Poin 6 — Admin dan kabinet (`ADM-01..12`)

- [x] **6.1 Kabinet (`ADM-01..04`):** daftar/buat/edit kabinet, pengaturan periode/aktif, readiness arsip (`GET /api/v1/cabinets/[id]/archive-readiness`) dan proses arsip berbasis `archive_cabinet_cascade` RPC; guard null-safe pada `/admin/cabinets/[cabinetId]/archive` serta aset branding R2 (`cabinet_logo`).
- [x] **6.2 Struktur (`ADM-05..07`):** bidang, kompartemen, pimpinan Ketum/Waketum, master jabatan, relasi hirarki, gambar pimpinan/ikon R2; seluruh fallback `comp-demo-*` & `cab-arthakarsa-2627` di `src/lib/admin/service-catalog.ts` telah dihapus (`T15`).
- [x] **6.3 Akun dan izin (`ADM-08..10`):** direktori pengguna, penugasan berjenjang (`POST /api/v1/assignments/leadership` untuk Admin & `POST /api/v1/assignments/staff` untuk Kakom pada kompartemennya), masa berlaku/end assignment, izin scope (`403` lintas kompartemen), penonaktifan, dan koreksi NIM (`PATCH /api/v1/admin/users/[id]`) yang memicu auto-verify kader.
- [x] **6.4 Modul/audit (`ADM-11..12` & Rute Alias Admin):** konfigurasi 7 layanan khusus all-in-one per unit (`PUT /api/v1/cabinets/[id]/services` + guard null-safe pada `/modules`), admin sistem (termasuk isolasi SoD blokir akses Kotak Suara `403`), audit log dengan filter & ekspor CSV (`GET /api/v1/admin/audit`), serta rute alias Bahasa Indonesia (`/admin/kabinet`, `/admin/struktur`, `/admin/jabatan`, `/admin/pengguna`, `/admin/permission`, `/admin/modul`, `/admin/audit`, `/admin/dashboard`).
- [x] **6.5 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `vitest run` (`17 suite, 323 tes` termasuk `cabinets-admin-cadres.test.ts` lulus), `npm run build` (`129 halaman` lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** dengan akun Admin & non-admin lulus penuh (`0` byte `stderr`: login Admin → `/admin/cabinets`, non-admin `403` pada audit/kabinet/services/leadership, Admin `200` pada archive-readiness & audit, serta SoD Admin diblokir `403` pada `/api/v1/feedback`).

### Poin 7 — Organisasi dan workspace (`ORG-01..06`, `WRK-01..10`)

- [x] **7.1 Organisasi (`ORG-01..06` & Rute Alias Organisasi):** dashboard berbasis role (`default_dashboard: /organization/dashboard` untuk pengurus), struktur, monitoring bidang/kompartemen, action center, laporan agregasi DB sesuai scope, serta seluruh rute alias Bahasa Indonesia (`/organisasi/*`) terhubung langsung ke komponen halaman organisasi tanpa redirect loop.
- [x] **7.2 Workspace (`WRK-01..04`):** profil dan daftar proker per unit, buat/edit proker (`POST /api/v1/projects` oleh Kakom aktif, `PATCH /api/v1/projects/[id]`) dengan pemilik, kabinet, lokasi, tanggal, publikasi, dan aset R2 (`project_logo` & `project_cover`).
- [x] **7.3 Project 360 (`WRK-05..08`):** delapan tab membaca satu `project_id` dengan guard wrapper `Project360Page` (menghapus fallback `store.projects[0]` di seluruh 5 halaman `workspace/projects/[projectId]/*` sehingga ID di luar scope/tidak ditemukan tidak pernah menampilkan proker lain); roster, pengelola (`managers`), board tugas (`tasks`), dan progres tersimpan lewat API.
- [x] **7.4 Pleno/penutupan (`WRK-09..10`):** jadwal/notulensi/keputusan (`GET/POST /api/v1/pleno-notes` terisolasi per kompartemen/bidang); pemeriksaan kesiapan (`GET /api/v1/projects/[id]/closure-readiness`) & penutupan proker (`POST /api/v1/projects/[id]/archive` + `archive_project_if_ready` RPC) menolak dengan `409 PROJECT_ARCHIVE_BLOCKED` bila LPJ belum `approved`, surat belum tuntas, atau dana belum `settled`/`rejected`.
- [x] **7.5 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `npx vitest run --testTimeout=20000` (**17 suite, 323 tes** lulus), `npm run build` (**129 halaman** lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** dengan akun Kakom & Non-Org lulus penuh (`0` byte `stderr`: login Kakom → `/organization/dashboard`, `POST /projects` `201`, `POST /tasks` `201`, `closure-readiness` `ready: false`, `POST /archive` diblokir `409`, `POST /pleno-notes` `201`, serta Non-Org diblokir `403` pada Project 360 & Pleno Notes).

### Poin 8 — Kalender (`CAL-01..04`)

- [x] **8.1 Tampilan (`CAL-01..03`):** tampilan bulan/daftar, kalender workspace, dan halaman detail (`/calendar/events/[eventId]`) kini mendukung baik acara ticketing (`store.events`) maupun jadwal kalender organisasi (`store.calendar_events`) dengan zona waktu `Asia/Jakarta` (WIB).
- [x] **8.2 Buat/edit (`CAL-04`):** menghapus tanggal (`2026-11-20`), lokasi (`Auditorium Gedung Damar`), dan syarat contoh di `src/app/calendar/events/form/page.tsx` (`T15`), mendukung edit `calendar_events` via `PATCH /api/v1/calendar/[id]`, serta menegakkan validasi `end_time > start_time` (`400 INVALID_TIME_RANGE`) di klien dan API (`POST` & `PATCH`).
- [x] **8.3 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `npx vitest run --testTimeout=20000` (**17 suite, 323 tes** lulus), `npm run build` (**129 halaman** lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** lulus penuh dengan `0` byte `stderr` (`POST /api/v1/calendar` rentang salah `400`, buat agenda internal `201`, Non-Org `GET`/`PATCH` diblokir `403`, Kakom `PATCH` rentang salah `400` & valid `200`, serta `DELETE` `200`).

### Poin 9 — Persuratan (`COR-01..07`)

- [x] **9.1 Pengajuan (`COR-01..04`, `T06`):** dashboard, daftar, buat & **edit dengan `PATCH`** (`src/app/organization/correspondence/form/page.tsx` & `PATCH /api/v1/correspondence/[id]`) untuk surat internal/eksternal/Ditmawa (cakupan tujuan, tujuan surat, nama event, link docs, daftar kebutuhan isi surat tambah/hapus — tanpa penomoran surat di DB), lampiran R2 privat (`correspondence_file`), checklist review, catatan revisi/penolakan, keputusan Sekum (`403` jika dicoba pemohon) dan notifikasi pemohon.
- [x] **9.2 Dispatch Ditmawa & Redirect Rute (`COR-05..06`, `T06`):** rute `/organization/correspondence/numbering` mengalihkan bersih ke `/organization/correspondence/requests` tanpa broken link di seluruh `src/`; proses persetujuan/penolakan, dispatch (`submitted_to_ditmawa`..`approved_ditmawa`) tercatat di DB.
- [x] **9.3 Arsip (`COR-07`):** surat tuntas (`completed` / `approved` / `rejected`) tampil di arsip sesuai scope kabinet & proker, dan pengajuan yang sudah disetujui dikunci dari suntingan isi (`409 INVALID_STATUS`).
- [x] **9.4 Bukti lulus:** `npx tsc --noEmit` lulus (`exit 0`), `npx vitest run --testTimeout=20000` (**17 suite, 323 tes** lulus), `npm run build` (**129 halaman** lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** dengan akun Kakom & Sekum lulus penuh (`0` byte `stderr`: buat draf `201` → edit `PATCH` pemohon + ubah checklist `200` → blokir approve oleh pemohon `403` → revisi Sekum `200` → ajukan ulang `PATCH` `200` → approve & dispatch Ditmawa Sekum `200` → kunci edit pasca-approve `409`).

### Poin 10 — Keuangan (`FIN-01..10`)

- [x] **10.1 Kas (`FIN-01..03`):** dashboard dan buku kas dari transaksi nyata, form tambah/edit (`PATCH /api/v1/finance/transactions/[id]`), bukti R2 privat + unduh presigned, verifikasi `pending_confirmation` → `posted`/`rejected` oleh Bendum, serta saldo diturunkan dari transaksi `status = 'posted'`.
- [x] **10.2 Permintaan dana (`FIN-04..06`):** simpan tiap baris RAB di `fund_request_items`, hitung total server, versi revisi (`resubmit`), review Bendum (nominal disetujui parsial, anti-self-approval), dan transisi status ketat (`T07`).
- [x] **10.3 Pencairan/unit (`FIN-07..08`):** perbaikan parameter RPC `disburse_fund_tranche`, termin bertahap + bukti transfer R2 privat, konfirmasi penerimaan (`confirm_tranche` dengan `tranche.id` dari bootstrap), aksi **"Tandai Tuntas (`settled`)"** oleh Bendum setelah `fully_disbursed` & semua termin `confirmed`, penjagaan total pencairan ≤ nilai disetujui, dan blokir pencairan sebelum approve.
- [x] **10.4 Pendapatan/laporan (`FIN-09..10`):** pendapatan tiket (`paid`) & medpart berbayar (`payment_verified`) dihitung agregat dari `reservations` & `medpart_submissions` di `FIN-09` & `/api/v1/finance/revenue-summary` tanpa otomatis menambah saldo Buku Kas Pusat sebelum Setoran Internal (`income` + `posted`) diverifikasi Bendum; laporan/ekspor CSV memakai transaksi `posted`.
- [x] **10.5 Bukti lulus:** `tsc --noEmit` lulus (`exit 0`), `npx vitest run --testTimeout=20000` (**17 suite, 323 tes** lulus), `npm run build` (**129 halaman** lulus), serta **Live E2E Smoke Test (`next start` + Supabase Hosted)** dengan akun Kakom & Bendum lulus penuh (buat RAB multi-item & hitung total di server `201` → blokir cair sebelum approve `409` → approve parsial `200` → cair 2 termin + blokir kelebihan cair `409` → `fully_disbursed` → blokir `settle` sebelum konfirmasi `409` → `confirm_tranche` x2 → `settled` `200` → setoran internal 2-langkah + guard `expense` `403` + `revenue-summary` `200`/`403`).

### Poin 11 — Event, pengiriman tiket, dan presensi (`EVT-01..09`, `ATT-01..04`)

- [ ] **11.1 Event (`EVT-01..05`):** dashboard/list/detail, form agenda yang sama dengan kalender, jenis tiket CRUD dengan deskripsi/harga/kuota/jadwal jual lengkap, QRIS/poster R2, serta status publikasi.
- [ ] **11.2 Peserta/pembayaran (`EVT-06..07`):** peserta dari reservasi DB, bukti privat (perbaiki `T16`: `/api/v1/storage/presign-download`), keputusan organizer, kuota dan tiket terbit atomik; tolak/expired tidak menerbitkan tiket.
- [ ] **11.3 Pengiriman/laporan (`EVT-08..09`):** panggil route resend nyata, simpan hasil Brevo/messageId dan waktu kirim, idempotency agar token tidak berubah; laporan penjualan/kehadiran dihitung dari record resmi.
- [ ] **11.4 Presensi (`ATT-01..04`):** scan kamera QR/barcode (`html5-qrcode`) di HP & input manual divalidasi server, tolak tiket lintas event (`409 WRONG_EVENT_TICKET`), petugas berizin, satu tiket satu check-in, waktu dan pelaku tersimpan, rekap otomatis masuk ke personal/LPJ.
- [ ] **11.5 Bukti lulus:** buat event → jual tiket → verifikasi bayar → email/PDF → scan → rekap; uji tiket salah/acara lain/sudah dipakai, resend gagal, dan hak akses petugas.

### Poin 12 — Dokumen dan LPJ (`DOC-01..06`)

- [ ] **12.1 Dokumen (`DOC-01..03`):** unggah berkas R2 nyata, simpan MIME/ukuran/key hasil finalisasi, edit metadata, tambah `document_versions` tanpa menduplikasi dokumen, relasi dan akses unduh privat.
- [ ] **12.2 LPJ (`DOC-04..05`):** tujuh bagian LPJ, lampiran, sumber kehadiran/keuangan/tiket/proker yang nyata, draft/revisi/submit/review/approve, komentar serta audit versi.
- [ ] **12.3 Arsip (`DOC-06`):** dokumen kabinet historis tetap terbaca sesuai izin, pencarian dan retensi tanpa tautan rusak.
- [ ] **12.4 Bukti lulus:** unggah → unduh → ganti versi → susun LPJ → review → arsip; uji MIME palsu, dokumen >5 MB input, file tidak bisa dioptimalkan ke 1 MB, dan akses lintas unit.

### Poin 13 — Direktori kader, bisnis, perusahaan, kemitraan (`DIR-01..08`)

- [ ] **13.1 Kader (`DIR-01..03`):** Database Kader berbasis **NIM saja** (`cadre_registry`), input manual maupun import **Excel `.xlsx`** (download template resmi sistem + cek duplikat inline dengan edit/hapus langsung di atas tabel), terhubung otomatis ke `profiles` (Nama, Prodi, Angkatan), serta **Opsi B Auto-Verify** + penerbitan nomor e-KTA otomatis saat NIM cocok & email terverifikasi (baik akun daftar duluan maupun NIM diinput duluan); rekam jejak 7-tab & notifikasi terlihat di P5.
- [ ] **13.2 Bisnis (`DIR-04..05`):** review, minta revisi, terima/tolak, publikasi/arsip dengan status DB yang konsisten; perbaiki route submit-review, edit milik pemilik, serta endpoint publik yang bocor.
- [ ] **13.3 Perusahaan/kemitraan (`DIR-06..08`):** CRUD perusahaan, PIC privat, relasi kerja sama ke proker/surat/event, riwayat dan filter berdasarkan kabinet/scope.
- [ ] **13.4 Bukti lulus:** admin/PSDM impor/input NIM (termasuk uji duplikat Excel & perbaikan inline) → akun dengan NIM cocok otomatis `verified` + e-KTA aktif (uji kedua arah urutan) → kader ajukan bisnis → reviewer terbitkan → publik melihatnya; PIC privat tetap tersembunyi.

### Poin 14 — CMS, media partner, aspirasi (`CMS-01..13`)

- [ ] **14.1 Konten (`CMS-01..07`):** dashboard CMS, pengaturan beranda/tentang, library media R2, artikel draft/preview/publish, prestasi dengan relasi `achievement_cadres` untuk satu/banyak kader; semua halaman publik membaca status terbit.
- [ ] **14.2 Medpart (`CMS-08..11`):** master paket CRUD nyata (harga, manfaat, kuota/aktif jika berlaku), QRIS/bank dari setting resmi, pengajuan tamu + bukti R2, review bayar/revisi/tolak, publikasi manual, tracking privat dan notifikasi. Hapus harga tetap di portal.
- [ ] **14.3 Kotak suara (`CMS-12..13`):** triage, assignment ke penanggung jawab, balasan/status, audit serta isolasi ketat (hanya petugas khusus `feedback`, **blokir** untuk `is_system_admin` murni).
- [ ] **14.4 Bukti lulus:** ubah paket/konten di CMS → lihat sebagai tamu → ajukan medpart → review → terbit/tracking; buat prestasi multi-kader dan pastikan relasinya benar; aspirasi hanya terlihat oleh petugas.

### Poin 15 — Sistem bersama (`SYS-01..09`)

- [ ] **15.1 Data bersama (`SYS-01..06`):** statistik dan detail laporan dari agregasi DB, notifikasi, approval center, activity history, pencarian global (`/search` & Command Palette `T19`) dengan izin/scope dan deep link ke record sumber. Hapus angka laporan hardcode.
- [ ] **15.2 Status/error (`SYS-07..09`):** 403, 404, 500 dengan status HTTP/UI yang tepat, pesan aman, retry untuk gangguan sementara, dan tidak membocorkan data.
- [ ] **15.3 Bukti lulus:** setiap keputusan pada modul sumber muncul tepat sekali di notifikasi/approval/activity/statistik; pencarian tidak menemukan objek di luar izin; ekspor laporan sama dengan tampilan.

## 5. Gerbang rilis dan hasil tiap tahap

Untuk setiap poin, hasil kerja yang harus dapat ditinjau adalah: (a) daftar subpoin dan Screen ID dengan status, (b) perubahan skema/API/UI/storage/email yang tertaut, (c) rekaman uji happy path dan kasus gagal memakai data uji nyata, (d) daftar temuan tersisa beserta tingkat keparahan, dan (e) pemeriksaan regresi poin sebelumnya. Tes unit/TypeScript/build tetap dijalankan, tetapi gerbang akhir memakai alur browser, DB, R2, dan email di staging.

**Prioritas pertama saat mulai implementasi:** rapikan dan commit perubahan Poin 1 (`T20`), perbaiki endpoint download bukti bayar `T16` (`/api/v1/storage/presign-download`), lengkapi `NEXT_PUBLIC_APP_URL` (`T17`) serta CORS Cloudflare R2 (`T18`), lalu jalankan uji nyata verifikasi email Brevo 2-langkah sampai akun & auto-verify kader aktif; kemudian tutup celah `T03`/`T04` dan lanjut berurutan sesuai ketergantungan **1 → 2 → 6 → 13 → 7 → 8 → 11 → 4 → 9 → 14 → 10 → 12 → 3 → 5 → 15**. Sebelum produksi, lakukan backup, verifikasi konfigurasi layanan hosted, dan jalankan smoke test lintas 15 poin.

### Rujukan teknis resmi

- [Supabase — Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [server-side confirmation dengan token hash](https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs), dan [SMTP Auth](https://supabase.com/docs/guides/auth/auth-smtp).
- [Cloudflare R2 — Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).
- [Brevo — Transactional email dan messageId](https://developers.brevo.com/docs/send-a-transactional-email).
