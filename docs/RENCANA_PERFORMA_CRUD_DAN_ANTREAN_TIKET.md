# Rencana implementasi: percepatan CRUD dan antrean pembelian tiket

Tanggal rencana: 14 Desember 2026. Dokumen ini adalah rencana dan pelacak progres, bukan bukti kapasitas produksi.

## Progres implementasi 14 Desember 2026

| Tahap | Status saat ini |
| --- | --- |
| A | Sebagian: penanda waktu API klien, request ID, dan `Server-Timing` bootstrap terpasang. Baseline klik sampai UI per 15 poin belum diukur. |
| B | Sebagian: halaman pilih/daftar tiket memakai endpoint detail event; reservasi tidak lagi menunggu refresh global. Bootstrap publik dipakai ulang 20 detik bila tidak berubah, dan pemanggilan `refresh()` yang serentak digabung. Migrasi CRUD seluruh 15 poin belum selesai. |
| C | Sebagian: email tiket dijadwalkan setelah respons dengan log `pending`; pembacaan konteks izin digabung menjadi satu RPC. Retry otomatis email dan profil query per fitur belum selesai. |
| D | Implementasi lokal: migrasi ACL/cron kedaluwarsa, verifikasi pembayaran atomik, dan lock reservasi per jenis tiket ditulis. Belum diterapkan atau diuji paralel pada database aktif. Idempotency key eksplisit belum ada. |
| E | Implementasi lokal: antrean per event berbasis Supabase untuk Vercel tanpa Redis, form menunggu admission, API memeriksa giliran, dan join digabung dalam satu RPC. Belum aktif karena migrasi database belum diterapkan/deploy belum dilakukan. |
| F | Skrip uji antrean staging tersedia; uji 100/500/1.000 pengguna dan metrik checkout belum dijalankan. Regresi lokal terakhir: 357 tes lulus. Build terhalang proses Turbopack di sandbox dan akses `fonts.googleapis.com` saat mencoba Webpack. |

Penerapan migration ke project Supabase aktif `pnurotpddeipbpeatjwq` belum dilakukan. Pemeriksaan persetujuan otomatis menolak percobaan pertama karena perubahan ACL/job permanen dan ketidakjelasan otorisasi project; setelah pengguna menjawab “lanjutkan”, pemeriksaan tetap menolak karena persetujuan belum menyebut project produksi serta perubahan ACL dan cron secara eksplisit. Jangan menerapkan migrasi lewat jalur lain. Urutan migrasi produksi sudah diperiksa dan `pg_cron` tersedia.

Pembacaan `pg_stat_statements` pada 14 Desember 2026 menunjukkan rata-rata waktu eksekusi per statement untuk sampel yang cocok: `profiles` 2,45 ms (132 panggilan), `cabinet_assignments` 1,97 ms (116), `ticket_reservations` 1,74 ms (34), dan `event_ticket_types` 1,19 ms (28). Ini adalah waktu di database, bukan latensi browser/API, dan statistik belum dipisah per route atau rentang waktu. Angka tersebut belum membuktikan penyebab lambatnya CRUD, tetapi memperkuat kebutuhan mengukur round trip, ukuran bootstrap, dan region Vercel terhadap Supabase Tokyo.

## Tujuan dan batasan

1. Setiap aksi CRUD memberi umpan balik cepat dan memperbarui hanya data yang terpengaruh, tanpa memuat ulang seluruh data aplikasi.
2. Pembeli tiket yang datang bersamaan menunggu di luar jalur reservasi; hanya jumlah yang dapat dilayani yang masuk. Database tetap menjadi sumber kebenaran untuk kuota, status pembayaran, dan tiket.
3. Perubahan tetap menjaga isolasi role/kabinet, audit wajib, batas unggahan 5 MB dan kompresi gambar maksimal 1 MB, serta integrasi Supabase, R2, dan Brevo.

Tidak ada target “nol waktu jaringan”. Target pengalaman pengguna adalah respons lokal segera untuk CRUD yang aman, dan status proses yang jelas untuk transaksi yang harus dikonfirmasi server. Pembeli tiket dapat sengaja menunggu di antrean.

## Temuan awal yang harus dijadikan baseline

- `src/lib/client/app-data.tsx`: `refresh()` mengambil ulang bootstrap publik dan privat dengan `no-store`. Pemanggilan `await refresh()` tersebar pada lebih dari 100 lokasi, sehingga simpan satu objek dapat menunggu puluhan kelompok pembacaan data.
- `src/lib/server/permissions.ts`: perhitungan izin pada request terautentikasi melakukan beberapa pembacaan Supabase.
- `src/app/api/v1/ticketing/reservations/route.ts`: batas saat ini 10 percobaan per IP per 600 detik; ini bukan pembatas jumlah pembeli serentak. Pengiriman tiket gratis menunggu PDF/Brevo sebelum respons.
- `supabase/migrations/202612120004_phase_1_5_ticket_token_and_rls_fixes.sql`: `reserve_event_ticket` mengunci baris event dan semua jenis tiketnya. Ini menjaga konsistensi tetapi membuat reservasi pada event yang sama saling menunggu.
- Tidak ditemukan jadwal `pg_cron` untuk `expire_stale_reservations()` pada pemeriksaan database aktif. Hak eksekusi fungsi tersebut pada database aktif perlu diselaraskan dengan kebijakan akses.

## Tahap A — Ukur dan petakan semua CRUD

- [ ] Tambahkan request ID dan pengukuran waktu untuk: browser (klik sampai UI berubah), route API, autentikasi/izin, Supabase, audit, penyimpanan, dan pekerjaan email/PDF. Hindari mencatat data pribadi atau rahasia.
- [ ] Bentuk matriks CRUD untuk 15 poin di `docs/RENCANA_AUDIT_INTEGRASI_15_POIN.md`: halaman, route, role, operasi, data yang berubah, pembaca yang perlu diperbarui, ukuran respons, dan p50/p95.
- [ ] Ukur minimal satu alur create, update, delete/status change, serta buka daftar/detail per kelompok fitur. Pisahkan waktu transfer berkas dari waktu simpan metadata.
- [ ] Catat lokasi aplikasi yang di-deploy, jalur domain melalui Cloudflare atau tidak, batas koneksi Supabase, dan apakah Worker/Durable Object tersedia. Informasi ini menentukan penempatan antrean.

**Selesai jika:** ada baseline terukur untuk semua kelompok fitur dan alur tiket; angka browser tidak dicampur dengan waktu SQL atau gateway.

## Tahap B — Ganti pemuatan ulang global dengan data per fitur

- [ ] Pertahankan bootstrap kecil hanya untuk identitas, role, kabinet aktif, dan navigasi. Keluarkan daftar transaksi/konten besar dari bootstrap.
- [ ] Gunakan cache query klien dengan kunci yang mencakup pengguna, role, kabinet, dan filter halaman. Setiap halaman mengambil daftar/detail dari endpoint berscope dan berhalaman; identitas/role yang berubah harus menghapus cache terkait.
- [ ] Setelah mutation berhasil, API mengembalikan objek/versi terbaru. Perbarui entitas tersebut di cache dan invalidasi hanya daftar/agregat terkait. Jangan mengganti `await refresh()` dengan `void refresh()` karena beban backend tetap ada.
- [ ] Terapkan pembaruan optimistis pada CRUD yang mudah dipulihkan, dengan rollback saat gagal. Pembayaran, kuota, approval, dan perubahan hak akses harus menunggu komit server sebelum dinyatakan berhasil.
- [ ] Terapkan pagination/limit dan pemilihan kolom yang diperlukan pada daftar besar. Cache data publik yang relatif stabil dengan masa berlaku dan invalidasi setelah publikasi; kuota tiket tetap dibaca dari sumber terkini.

**Urutan migrasi supaya semua 15 poin tercakup:**

| Gelombang | Poin fitur | Contoh data yang dipisah dari bootstrap |
| --- | --- | --- |
| B1 | 1, 2, 15 | sesi, izin, notifikasi, pencarian, statistik |
| B2 | 3, 5, 13, 14 | konten publik, profil, bisnis, kader, mitra, CMS |
| B3 | 6, 7, 8, 9, 12 | admin, kabinet, proker, surat, dokumen, LPJ |
| B4 | 10, 11 | keuangan, event, peserta, presensi |
| B5 | 4 | pemilihan tiket, reservasi, pembayaran, status, e-tiket |

Setiap gelombang wajib memeriksa create/read/update/delete atau transisi status yang tersedia, role dan scope, data daftar/detail setelah perubahan, loading/error, dan tidak adanya pengambilan ulang bootstrap penuh setelah mutation. Penanda selesai pada audit 15 poin yang lama tidak otomatis berarti target performa ini selesai.

## Tahap C — Percepat jalur backend

- [ ] Profilkan pemeriksaan izin per request; gabungkan pembacaan yang aman atau cache singkat dengan invalidasi saat role/assignment berubah. Uji pencabutan akses dalam sesi aktif.
- [ ] Pastikan query menggunakan filter scope dan indeks yang sesuai dengan pola daftar/detail; gunakan `EXPLAIN (ANALYZE, BUFFERS)` untuk query yang benar-benar lambat. Tinjau temuan RLS Supabase setelah ada jalur query terukur.
- [ ] Jadikan pekerjaan sampingan seperti PDF, Brevo, dan notifikasi sebagai job/outbox yang dapat dicoba ulang. Audit yang wajib harus tetap atomik atau terjamin tersimpan bersama operasi utama. Respons tiket gratis tidak menunggu pengiriman email.
- [ ] Cek jarak region aplikasi ke Supabase dan dampak lintasan jaringan sebelum mengubah lokasi hosting/database.

**Selesai jika:** p95 klik-sampai-umpan-balik CRUD sederhana turun nyata dari baseline, seluruh alur role tetap benar, dan perubahan satu objek tidak menimbulkan refetch aplikasi penuh. Sasaran awal yang diuji pada jaringan yang disepakati: p95 umpan balik simpan CRUD sederhana <= 1 detik; angka final ditetapkan setelah baseline.

## Tahap D — Benahi fondasi transaksi tiket

- [ ] Tambahkan idempotency key untuk percobaan reservasi agar retry jaringan tidak membuat reservasi ganda; pertahankan constraint NIM, kuota atomik, dan aturan status event.
- [ ] Refaktor `reserve_event_ticket` agar bagian kritis singkat dan kunci kuota terfokus pada jenis tiket terkait. Tinjau ulang semua jalur yang mengubah kuota (reservasi, verifikasi bayar, penolakan, pembatalan, kedaluwarsa) dan urutan kuncinya sebelum migrasi.
- [ ] Jadwalkan pembersihan reservasi kedaluwarsa secara berkala dan bertahap melalui Supabase Cron/pekerja terkontrol; pantau kegagalan job. Kurangi pembersihan massal di transaksi pembelian.
- [ ] Batasi eksekusi langsung fungsi pembersihan dan RPC istimewa pada role yang tepat; cocokkan ACL database aktif dengan migration. Pertahankan rate limit anti-abuse terpisah dari antrean, pastikan sumber IP hanya berasal dari proxy tepercaya, dan atasi fallback `unknown-client-ip` yang bisa menyatukan seluruh pengunjung dalam satu batas.
- [ ] Uji transaksi paralel dengan stok tipis, dua jenis tiket, retry, pembatalan, pembayaran tepat saat kedaluwarsa, dan kegagalan email.

**Selesai jika:** tidak ada oversell, kuota kembali saat reservasi kedaluwarsa/ditolak, dan transaksi paralel tidak macet atau membuat reservasi/tiket ganda.

## Tahap E — Antrean per event di depan API reservasi

- [x] Pilih jalur awal untuk kondisi deploy Vercel tanpa Redis: state antrean bersama disimpan di Supabase Postgres; tidak menggunakan memori instance Next.js. Join memakai satu RPC atomik, polling status membaca satu baris berindeks dengan jeda 10 detik dan jitter, admission dijalankan dalam batch kecil melalui `pg_cron`. Ini mitigasi awal yang perlu dibuktikan lewat uji beban; bila polling membebani database, pindahkan status/sesi antrean ke Redis terkelola atau Cloudflare Durable Object/Waiting Room.
- [ ] Jika memakai Cloudflare Waiting Room terkelola, verifikasi cakupan halaman **dan** API. Konfigurasi resminya memiliki batas minimum sekitar 200 sesi aktif dan 200 pengguna baru/menit; bila backend membutuhkan batas lebih kecil, pakai pengendali masuk tambahan atau antrean khusus. Periksa ketersediaan paket dan domain sebelum memilihnya.
- [x] Buat status antrean per event: `belum dibuka`, `menunggu`, `boleh masuk`, `terjual habis`, `ditutup`. UI menampilkan nomor antrean, reconnect menggunakan cookie HttpOnly dan sesi hash; polling memakai jeda serta jitter. Perkiraan waktu belum ditampilkan karena laju admission belum diukur.
- [x] Saat giliran tiba, API reservasi melakukan claim atomik status admission untuk sesi/event sebelum RPC reservasi; sesi tidak dapat dipakai ulang dan lease memiliki batas waktu. API reservasi langsung tanpa admission ditolak. Akses status/upload bukti bayar untuk reservasi yang sudah dibuat tetap tersedia.
- [ ] Batasi sesi checkout aktif **dan** laju reservasi baru berdasarkan hasil uji kapasitas Tahap F. Lepaskan slot checkout setelah selesai, kedaluwarsa, atau lease sesi habis; retry/reconnect tidak boleh menggandakan slot. Masa reservasi 180 detik baru dimulai ketika transaksi reservasi berhasil, bukan ketika masuk antrean.
- [x] Kontrol aktif/nonaktif per event dan jalur fail-closed sudah disiapkan. Jika job antrean tertinggal lebih dari 45 detik, polling menampilkan error pemulihan dan endpoint reservasi tetap gagal tertutup. Pengaktifan produksi menunggu migrasi dan deploy terkoordinasi.

**Selesai jika:** 1.000 kedatangan serentak tidak menghasilkan 1.000 panggilan reservasi serentak, API menolak bypass tanpa token, antrean tetap berfungsi setelah reconnect, dan pengguna menerima status yang benar.

## Tahap F — Uji beban, rilis bertahap, dan observasi

- [ ] Uji staging pada 100, 500, lalu 1.000 kedatangan serentak dengan campuran tiket gratis/berbayar, beberapa jenis tiket, retry, jaringan putus, dan peserta yang berbagi IP. Uji juga polling antrean, bukan hanya RPC reservasi.
- [ ] Ukur p50/p95/p99: waktu masuk antrean, admission, API reservasi, waktu tunggu kunci DB, koneksi, error 429/5xx, backlog email, job kedaluwarsa, dan akurasi kuota.
- [ ] Tetapkan batas admission dari hasil uji; jangan mengasumsikan angka aman sebelum pengukuran. Target integritas: nol oversell, nol bypass antrean, nol tiket ganda dari retry, dan semua pembeli mendapat hasil yang dapat dipahami.
- [ ] Aktifkan bertahap pada event internal/staging lalu event publik kecil. Sediakan feature flag dan rollback: penghentian admission baru, penyelesaian reservasi yang sudah diterima, dan pemulihan antrean tanpa mengubah kuota yang telah tercatat.
- [ ] Lakukan regresi 15 poin setelah perubahan bootstrap/izin, serta cek build, TypeScript, unit/integration test, dan smoke test dengan backend nyata.

## Urutan dependensi

`A -> B -> C` untuk CRUD. `A -> D -> E -> F` untuk tiket. Tahap B/C dan D dapat dikerjakan berurutan atau oleh tim berbeda setelah baseline; rilis antrean harus menunggu fondasi transaksi tiket dan uji F.

## Referensi teknis

- [Cloudflare Waiting Room: pengaturan dan batas admission](https://developers.cloudflare.com/waiting-room/reference/configuration-settings/)
- [Supabase Cron](https://supabase.com/docs/guides/cron)
- [PostgreSQL: penguncian baris](https://www.postgresql.org/docs/current/explicit-locking.html)
