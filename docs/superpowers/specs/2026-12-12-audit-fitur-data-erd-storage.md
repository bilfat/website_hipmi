# Audit Menyeluruh Fitur, Kebutuhan Data, Arsitektur Storage Cloudflare R2, ERD Supabase & Peta API — HIPMI CENTRAL

> **Status Dokumen:** Final — Siap Persetujuan Akhir (`superpowers:brainstorming` -> `superpowers:writing-plans`)  
> **Stack Terkunci:** **Supabase** (PostgreSQL + Auth + Session + Native MFA TOTP + RLS) · **Cloudflare R2** (2 Bucket: `hipmi-public-media` + `hipmi-private-vault`) · **Brevo** (Transactional Email untuk OTP Cek Tiket & E-Tiket) · **Next.js App Router** (Unified REST API `/api/v1/*`)  
> **Cakupan Audit:** 100% seluruh 146 screen, modal, form, filter, laporan, dan berkas unggahan pada codebase HIPMI CENTRAL.

---

# RINGKASAN KEPUTUSAN ARSITEKTUR & PENDEKATAN (APPROACHES)

### Tujuan, Batasan & Non-Goals
- **Tujuan (Goals):** Mengganti seluruh `localStorage` mock store menjadi backend produksi yang konsisten, aman (*Segregation of Duties* 2 lapis: API Policy Guard + PostgreSQL RLS), anti-oversell kuota tiket, alur persuratan ringkas berbasis checklist Sekum, dan 100% dinamis lintas periode kabinet (termasuk konten *Tentang Kami*, *Homepage*, serta profil **Ketua Umum & Wakil Ketua Umum**).
- **Batasan (Constraints):** Mempertahankan seluruh 146 screen & 7 Keputusan Final Arsitektur yang sudah diverifikasi di frontend; 0 biaya egress media via Cloudflare R2; 1 akun multi-penugasan lintas kabinet lewat `cabinet_assignments`.
- **Non-Goals:** Tidak membangun sistem pembayaran payment-gateway otomatis (QRIS tetap verifikasi bukti bayar oleh Panitia/Medkom sesuai aturan organisasi), tidak memisahkan backend ke microservice terpisah (cukup Next.js App Router API Routes + Supabase PostgreSQL RPC).

### Pendekatan yang Dipertimbangkan & Dipilih
1. **Pendekatan Database & Auth:** *Supabase (PostgreSQL + Auth + Session + RLS)* vs *Custom Express + Self-hosted Postgres + Custom JWT*. **Dipilih: Supabase**, karena menyediakan Auth, HTTP-only session (`@supabase/ssr`), RLS langsung di level tabel, serta PostgreSQL RPC untuk transaksi atomik tanpa mengelola infrastruktur auth manual.
2. **Pendekatan Object Storage:** *1 Bucket Public* (tidak aman untuk bukti bayar/RAB/surat) vs *1 Bucket Private* (lambat untuk web publik & membebani server) vs **2 Bucket Cloudflare R2 (`hipmi-public-media` + `hipmi-private-vault`)**. **Dipilih: 2 Bucket R2** — biaya identik (\$0 per bucket & \$0 egress), aset publik super cepat lewat CDN, sementara berkas sensitif terlindungi penuh via Presigned URL berbatas waktu.
3. **Pendekatan Konten Publik & Profil Pimpinan:** *Hardcoded di Frontend* vs **Penuh di Database (`cms_site_settings` + `cabinet_leadership_profiles`)**. **Dipilih: Penuh di Database**, khusus menyorot **Ketua Umum & Wakil Ketua Umum** per kabinet agar setiap pergantian kabinet tidak membutuhkan edit kode.

---

# BAGIAN 1 — AUDIT KESELURUHAN FITUR & KEBUTUHAN DATA (BAHASA BISNIS)

> Pada bagian ini sengaja **tidak** ditulis nama kolom teknis database; seluruh kebutuhan data dijabarkan secara menyeluruh agar semua detail bisnis terlihat sebelum diterjemahkan menjadi tabel.

## 1.1 Area Publik Website (Tanpa Login)

1. **Beranda Publik**
   - **Kebutuhan data:** Pengaturan konten hero (kata latar, lencana, judul utama, deskripsi singkat, teks & tautan tombol aksi, kalimat pesan utama, foto & biodata ringkas 2 pimpinan hero), metrik ringkasan organisasi (tahun berdiri, jumlah bidang, kompartemen, kader aktif), daftar manfaat menjadi kader, 4 bidang beserta kompartemen & ikon 3D-nya, 4 agenda/event terbaru beserta gambar poster & ringkasan harga, etalase bisnis kader terpublikasi, galeri prestasi kader terbaru, 3 berita terbaru, serta tautan layanan Kotak Suara & Media Partner.
2. **Tentang Kami**
   - **Kebutuhan data:** Sejarah organisasi per era/periode (rentang tahun, judul era, nama pemimpin, nama kabinet, ringkasan, sorotan capaian, daftar program, sumber catatan), 5 misi organisasi, tahapan jenjang kaderisasi per semester (tahun, semester, peran, status keanggotaan, ringkasan, syarat), filosofi logo HIPMI, struktur jenjang kelembagaan (BPP–BPD–BPC–HIPMI PT), dan daftar merek/usaha alumni.
3. **Profil Kabinet (Daftar & Detail Kabinet Aktif/Arsip)**
   - **Kebutuhan data:** Identitas kabinet (nama kabinet, tahun mulai & selesai periode, logo kabinet, filosofi, visi, daftar misi, status aktif/arsip), **Profil Spotlight Ketua Umum & Wakil Ketua Umum** (nama, jabatan Ketum/Waketum, sub-jabatan, tag, fakultas, prodi, foto resmi, kutipan visi kepemimpinan, daftar mandat/tugas inti, daftar rekam jejak/prestasi unggulan, email resmi, tautan LinkedIn — **tersimpan penuh di database**), **Mindmap Filosofi Logo Kabinet** (nama elemen, posisi kiri/kanan, gambar potongan logo, makna singkat, filosofi lengkap, warna aksen), bagan struktur organisasi (BPH, bidang, kompartemen), dan direktori pengurus kabinet (nama, jabatan, unit, fakultas, prodi, NIM, email, foto, biodata singkat).
4. **Direktori Bidang, Kompartemen & Program Kerja Publik**
   - **Kebutuhan data:**
     - *Bidang:* kode bidang, nama, ketua bidang, fakultas ketua, tagline, deskripsi, mandat, area fokus, warna tema, ikon 3D, daftar kompartemen & proker di bawahnya.
     - *Kompartemen:* kode kompartemen, nama, bidang induk, ketua kompartemen, deskripsi, daftar proker di bawahnya.
     - *Program Kerja:* nama proker, bidang & kompartemen pemilik, tujuan, deskripsi, logo/gambar proker, tag, tanggal mulai, tanggal acara utama, opsi sembunyikan tanggal acara utama ke publik (tampil *Coming Soon*), lokasi, status operasional, catatan progres naratif (tahapan, capaian, kendala, rencana), dan tautan ke agenda/tiket terkait.
5. **Agenda Publik & Sistem Ticketing (Gratis & Berbayar)**
   - **Daftar & Detail Agenda:** judul acara, deskripsi, unit penyelenggara, gambar poster, kategori gratis/berbayar, jadwal mulai & selesai, lokasi, syarat & ketentuan publik, daftar jenis tiket (nama tiket, deskripsi, harga, sisa kuota, jadwal penjualan, status tersedia/habis/tutup).
   - **Formulir Pendaftaran Peserta (Tanpa Wajib Login):** pilihan jenis tiket, nama lengkap peserta, NIM, nomor WhatsApp, email, fakultas, program studi (tergantung fakultas), persetujuan syarat & ketentuan.
   - **Halaman Pembayaran QRIS (Khusus Berbayar):** kode pendaftaran, ringkasan tiket & total nominal, gambar kode QRIS acara, batas waktu reservasi 180 detik (countdown), unggahan file bukti transfer, centang konfirmasi sudah membayar.
   - **Status Pendaftaran:** status pembayaran, status registrasi, nama file & waktu unggah bukti bayar, kode e-tiket jika sudah terbit, alasan penolakan jika ditolak.
   - **Cek Tiket via NIM + Verifikasi OTP:** input NIM peserta, kode OTP 6 digit (berlaku sementara dengan jeda kirim ulang 60 detik), daftar seluruh tiket & pendaftaran yang cocok dengan NIM tersebut.
   - **Halaman E-Tiket Digital:** nomor token tiket, kode QR/barcode untuk scan hari-H, identitas peserta & acara, status sudah/belum hadir, tombol cetak/unduh.
6. **Portal Berita & Artikel Publik**
   - **Kebutuhan data:** judul berita, tautan ramah URL (slug), kategori, ringkasan, isi lengkap artikel, gambar sampul, nama penulis, estimasi waktu baca, tanggal tayang, dan pencarian/filter kategori.
7. **Portal Karya Kader (Bisnis Kader & Prestasi Kader)**
   - **Bisnis Kader:** nama usaha, kategori usaha, nama pemilik kader, fakultas pemilik, deskripsi usaha, foto/logo usaha, daftar produk/jasa, nomor kontak publik/WhatsApp, tautan media sosial (Instagram, TikTok, Website), dan filter kategori/pencarian.
   - **Prestasi Kader:** judul prestasi, kategori, tingkat (Universitas/Regional/Nasional/Internasional), tahun, deskripsi, daftar kader peraih (bisa 1 orang atau tim banyak kader), foto/dokumen sertifikat, gelar juara/medali, instansi penyelenggara, nomor sertifikat, dan filter tingkat/pencarian.
8. **Layanan Media Partner Publik (Tanpa Login)**
   - **Info Paket:** daftar paket gratis & berbayar, harga paket, daftar keuntungan/benefit, syarat ketentuan, dan gambar QRIS paket berbayar.
   - **Formulir Pengajuan:** nama pemohon, nama instansi/organisasi, email kontak, nomor WhatsApp, nama acara, pilihan paket (gratis/berbayar), tanggal rencana tayang, unggahan/tautan poster materi, unggahan bukti transfer (jika berbayar) -> menghasilkan **Kode Tracking Unik**.
   - **Cek Status Pengajuan:** input kode tracking -> menampilkan status terbaru, detail paket & biaya, tanggal tayang yang diminta, dan catatan reviewer.
9. **Kotak Suara Publik (Aspirasi Privat)**
   - **Kebutuhan data:** kategori masukan (Aspirasi / Kritik / Saran / Pertanyaan), judul pokok masukan, uraian lengkap pesan, nama pengirim (opsional, bawaan Anonim), kontak pengirim (opsional) -> menghasilkan **Kode Tanda Terima Privat**.

---

## 1.2 Area Autentikasi & Keamanan Akun

1. **Registrasi Akun Mahasiswa**
   - **Kebutuhan data:** nama lengkap sesuai KTM, email kampus, NIM, nomor WhatsApp aktif, fakultas, program studi (mengikuti fakultas), kata sandi, konfirmasi kata sandi, centang pernyataan keabsahan data. *(Saat mendaftar, sistem otomatis mencocokkan NIM dengan daftar NIM kader resmi dari PSDM/Admin).*
2. **Verifikasi Email & Login**
   - **Kebutuhan data:** email atau NIM, kata sandi, opsi ingat saya, verifikasi token/OTP email untuk mengaktifkan akun.
3. **Lupa & Reset Kata Sandi**
   - **Kebutuhan data:** email terdaftar, tautan/kode reset dari Supabase Auth, kata sandi baru & konfirmasi.
4. **Halaman Status Akun**
   - **Kebutuhan data:** identitas ringkas akun, status akun (menunggu verifikasi email / nonaktif / ditangguhkan), informasi kontak bantuan admin.

---

## 1.3 Area Personal (Mahasiswa Umum & Kader Non-Pengurus)

1. **Dashboard Personal**
   - *Untuk Mahasiswa Umum:* jumlah tiket aktif, jumlah agenda publik terbuka, jumlah kehadiran & sertifikat, jumlah notifikasi belum dibaca, daftar tiket siap check-in, rekomendasi agenda publik, info alur menjadi kader (DPO).
   - *Tambahan Khusus Kader Terverifikasi:* jumlah proker yang diikuti, jumlah bisnis saya, pengumuman internal kader, pratinjau kartu e-KTA & tingkatan kader (Tingkat 1/2/3), ringkasan status kurasi bisnis milik sendiri.
2. **Profil Saya & Edit Profil**
   - **Kebutuhan data:** nama lengkap, NIM (terkunci — tidak bisa diubah sendiri), email, nomor WhatsApp, fakultas, program studi, foto profil/avatar, peran saat ini, status keanggotaan kader, tanggal bergabung.
3. **Keamanan & Preferensi Akun**
   - **Kebutuhan data:** kata sandi lama & baru, preferensi notifikasi (dalam aplikasi, email, pengingat acara), pengaturan verifikasi dua langkah (2FA), info sesi perangkat aktif, tombol keluar (logout).
4. **Aktivitas Saya (Tiket, Kehadiran & Sertifikat, Keterlibatan Proker)**
   - **Tiket & Pendaftaran:** daftar e-tiket (QR, jadwal, lokasi, status hadir) dan riwayat pendaftaran/pembayaran.
   - **Kehadiran & E-Sertifikat:** daftar acara yang sah dihadiri (check-in), waktu check-in, nomor e-sertifikat otomatis, tampilan cetak sertifikat.
   - **Proker Saya (khusus Kader / anggota roster):** daftar proker tempat terlibat (filter per kabinet, bidang, kompartemen, proker), jabatan kepanitiaan, status proker, daftar tugas terkait (baca saja), dan 5 riwayat aktivitas pribadi terakhir.
5. **Keanggotaan (Khusus Kader Terverifikasi)**
   - **e-KTA Digital & Jenjang:** nomor induk anggota e-KTA, QR verifikasi anggota, nama, NIM, fakultas/prodi, nama kabinet, tingkatan kader (1/2/3), lini masa tahapan kaderisasi (DPO, LKK, Pelantikan).
   - **Riwayat Jabatan & Kepanitiaan:** seluruh riwayat penempatan struktural lintas kabinet (jabatan, unit, nama kabinet, nomor SK, status aktif/demisioner) + riwayat amanah kepanitiaan proker.
   - **Bisnis Saya:** daftar usaha milik sendiri beserta status kurasi & status tayang publik; formulir tambah/edit usaha (nama usaha, kategori, deskripsi, foto/logo usaha, daftar produk/jasa, nomor WhatsApp publik, tautan Instagram/TikTok/Website, opsi langsung ajukan kurasi).
6. **Notifikasi Personal**
   - **Kebutuhan data:** daftar notifikasi milik pengguna (kategori, judul, isi pesan, tautan tujuan, status sudah/belum dibaca, waktu), filter belum dibaca, tombol tandai semua dibaca.

---

## 1.4 Area Admin Sistem (Eksklusif `Admin Sistem`)

1. **Cabinet Center & Manajemen Periode Kabinet**
   - **Kebutuhan data:** daftar kabinet aktif & arsip, jumlah bidang/kompartemen/proker/pengguna per kabinet; formulir tambah/edit kabinet (nama, tanggal mulai & selesai periode, logo kabinet, filosofi, visi, daftar misi, status aktif/arsip, profil Ketua Umum & Wakil Ketua Umum, elemen filosofi logo).
2. **Validasi Kesiapan & Arsip Kabinet**
   - **Kebutuhan data:** pemeriksaan otomatis tanggungan periode (jumlah proker belum diarsipkan, LPJ belum disahkan, surat belum selesai, pengajuan dana belum tuntas), teks konfirmasi eksplisit (`ARSIPKAN`), penguncian kabinet jadi Read-Only & pengakhiran seluruh penempatan aktif pada kabinet tersebut.
3. **Struktur Organisasi, Master Jabatan & Penempatan Pimpinan/Unit**
   - **Bidang & Kompartemen:** CRUD Bidang (nama, kode, deskripsi, mandat, ikon 3D, warna tema, area fokus) & CRUD Kompartemen (bidang induk, nama, kode, deskripsi).
   - **Master Jabatan:** daftar & tambah/edit master jabatan struktural (nama jabatan, tingkatan BPH/Bidang/Kompartemen/Staff, peran sistem baku, deskripsi tugas).
   - **Penempatan Pimpinan & Kepala Unit:** pencarian kader terverifikasi via NIM/nama/email/e-KTA, penetapan jabatan (`Ketum`, `Waketum`, `Sekjen`, `Sekum`, `Bendum`, `Kabid` + pilih Bidang, `Kakom` + pilih Kompartemen, atau lepas jabatan jadi Kader Biasa), nomor SK, tanggal mulai/berakhir. *(Staff Kompartemen tidak ditempatkan di sini, melainkan oleh Kakom di Workspace Kompartemen).*
4. **Manajemen Pengguna, Database Kader & Rekam Jejak 7-Tab**
   - **Kebutuhan data:** pencarian & filter seluruh akun, tambah/edit pengguna, **koreksi NIM terkunci**, ubah status akun (aktif / menunggu verifikasi / nonaktif / ditangguhkan), ubah status kader & terbitkan nomor e-KTA, hapus data duplikat, serta halaman **Rekam Jejak 7-Tab** (Identitas, Keanggotaan & e-KTA, Riwayat Jabatan lintas kabinet, Proker diikuti, Kegiatan/Tiket, Bisnis & Prestasi, Riwayat Aktivitas).
5. **Distribusi 7 Paket Layanan Khusus & Kebijakan Reviewer LPJ**
   - **Kebutuhan data:** pemetaan 1 Kompartemen pengelola untuk masing-masing dari 7 Paket Layanan Khusus All-in-One (`Database Kader`, `Kader Berprestasi`, `Media Partner`, `Berita & Artikel`, `Kotak Suara`, `Bisnis Kader`, `Sponsor & Mitra`), ditambah kebijakan siapa yang berwenang mengesahkan LPJ (`Pimpinan Kabinet saja`, `Sekum saja`, atau `Keduanya`).
6. **Manajemen Hak Akses Admin Sistem**
   - **Kebutuhan data:** daftar pemegang otoritas Admin Sistem, pencarian kader via NIM untuk memberikan akses Admin Sistem, pencabutan akses Admin Sistem (dengan perlindungan anti-cabut diri sendiri), dan tabel referensi batas wewenang organisasi.
7. **System Audit Log (Read-Only Permanen)**
   - **Kebutuhan data:** waktu kejadian, aktor pelaku, jenis tindakan, tipe entitas, ID entitas, kondisi sebelum perubahan, kondisi sesudah perubahan, pencarian, filter tipe entitas, dan ekspor CSV.

---

## 1.5 Area Organization Management & Fitur Sistem Bersama

1. **Dashboard Organisasi (Dinamis per Role)**
   - **Kebutuhan data:** 4 KPI adaptif sesuai jabatan, blok pengumuman jadwal kalender hari ini (aktif sejak 00.01 WIB), grid/daftar kartu program kerja (filter bidang, kompartemen, status, pencarian, sortir, penanda proker butuh perhatian), serta lini masa tindakan & jadwal gabungan (surat, RAB, LPJ, jadwal kalender dengan filter rentang 7/30 hari).
2. **Overview Struktur Kabinet & Monitoring Bidang / Kompartemen**
   - **Kebutuhan data:** susunan BPH, daftar bidang & kompartemen beserta pimpinan masing-masing, jumlah proker & surat per unit, serta ringkasan status proker di bawah bidang/kompartemen.
3. **Action Center & Universal Approval Center**
   - **Kebutuhan data:** agregasi antrean butuh tindak lanjut sesuai otoritas pengguna (surat menunggu review Sekum, RAB menunggu review/pencairan/settlement Bendum, LPJ menunggu pengesahan, pembayaran tiket menunggu verifikasi panitia, bisnis kader menunggu kurasi, medpart menunggu review, kader menunggu konfirmasi NIM).
4. **Statistik & Laporan Kinerja Organisasi**
   - **Kebutuhan data:** filter per kabinet, bidang, kompartemen, dan semester (Smt 1 / Smt 2), total proker & serapan anggaran, total surat terbit, total peserta & tingkat kehadiran event, tabel rekap lintas proker, ekspor CSV & cetak laporan.
5. **Fitur Sistem Bersama (Notifikasi, Activity History, Global Search)**
   - **Notifikasi:** pusat notifikasi lintas modul dengan filter kategori & status baca.
   - **Riwayat Aktivitas:** catatan jejak operasi harian (pelaku, tindakan, target, modul, waktu) dengan filter modul & pencarian.
   - **Pencarian Global:** pencarian lintas modul (event, surat, dana, kader, bisnis, artikel) yang otomatis disaring sesuai hak akses pengguna.

---

## 1.6 Area Workspace (Bidang, Kompartemen & Program Kerja 360) & Kalender

1. **Workspace Bidang (Mode Pemantauan Kabid & Top Management)**
   - **Kebutuhan data:** profil & deskripsi bidang, daftar kompartemen di bawahnya, seluruh proker bidang, statistik surat & RAB bidang, akses ke kalender unit.
2. **Workspace Kompartemen (Kakom & Staff Kompartemen)**
   - **Kelola Staff Kompartemen (Khusus Kakom):** daftar Staff aktif kompartemen, pencarian kader terverifikasi via NIM untuk menunjuk Staff baru, dan tombol cabut Staff (mengubah penugasan jadi berakhir tanpa menghapus riwayat).
   - **Daftar & Pembuatan Proker (Khusus Kakom):** buat proker baru (nama, tujuan, deskripsi, tanggal mulai, tanggal acara utama opsional, lokasi, penunjukan langsung Pengelola Proker via NIM).
   - **Pleno & Notulensi Unit:** sinkronisasi jadwal pleno dari kalender, catatan notulensi (judul rapat, tanggal, pimpinan rapat, tenggat tindak lanjut, ringkasan pembahasan, daftar keputusan, daftar tindak lanjut).
3. **Workspace Program Kerja 360 (7 Tab Terpadu)**
   - **Identitas & Status Proker:** edit nama, tujuan, lokasi, unggahan/tautan logo proker (wajib terisi sebelum status *Sedang Berjalan* atau *Terpublikasi*), status operasional (`draft -> planned -> ongoing -> post_event -> archived`), status publikasi.
   - **Progres Naratif & Task Board:**
     - Catatan progres naratif (tahapan, capaian, kendala, rencana tindak lanjut — tanpa angka persentase).
     - Task Board 4 kolom (judul tugas, deskripsi, status `To Do / In Progress / Blocked / Done`).
   - **Penunjukan Pengelola Proker (Khusus Kakom):** tunjuk & cabut Manager Proker via lookup NIM (wajib kader terverifikasi).
   - **Tim & Roster Panitia:** tambah/edit/hapus anggota panitia (nama, NIM opsional — otomatis menautkan ke akun jika cocok, nama jabatan panitia, tingkat akses Manager/Member, status aktif/berakhir), serta turun-pangkat Manager ke Member oleh Kakom.
   - **Tab Terintegrasi Proker:** agenda/event milik proker, persuratan milik proker, RAB & transaksi kas proker, dokumen & LPJ proker, serta riwayat aktivitas & audit proker.
   - **Penutupan & Arsip Proker (Khusus Kakom):** validasi otomatis 3 syarat wajib (LPJ disetujui, seluruh surat proker tuntas, seluruh dana proker tuntas/ditolak) + indikator lunak sisa Task Board -> mengunci Proker ke status `archived` (Read-Only) dan mengakhiri penugasan Manager aktif.
4. **Kalender Organisasi Satu Pintu**
   - **Kebutuhan data:** judul jadwal, kategori (Pleno / Rapat / Event Formal / Main Event Proker / Lainnya), tanggal & jam mulai–selesai, lokasi, deskripsi, visibilitas (internal/publik), kaitan opsional ke proker/event/unit, deteksi bentrok jadwal lunak (peringatan tanpa memblokir), tampilan bulan/daftar, serta hapus/batal jadwal.

---

## 1.7 Modul Operasional Inti

1. **Persuratan Terpusat & Tracking Ditmawa (Tanpa Nomor Surat di Database)**
   - **Pengajuan Surat ke Sekum:** jenis tujuan surat (**Internal** atau **Eksternal**), tujuan surat (diketik bebas — baik unit/pihak internal maupun instansi eksternal), nama event/program kerja terkait (plus kaitan opsional ke proker), **tautan Google Docs** berkas surat (serta opsional unggah file lampiran), jalur Ditmawa (jika ditujukan ke Ditmawa), deskripsi singkat, dan **daftar kebutuhan isi surat dinamis (tambah & hapus poin bebas)** seperti TTD Ketum, Stempel BPC, Kop Surat, Lampiran Proposal/RAB, dll. *(Tidak ada generator atau penyimpanan nomor surat di database).*
   - **Tabel Daftar Surat Masuk & Review (Khusus Sekum):** semua pengajuan langsung tampil sebagai **tabel daftar surat masuk** di halaman Sekum (menampilkan jenis tujuan internal/eksternal, tujuan surat, nama event, tautan Docs, progres ceklis kebutuhan, status); Sekum dapat mencentang/menambah/menghapus butir kebutuhan surat, memberi catatan reviewer, meminta revisi, menyetujui/menyelesaikan, menolak, atau membuka kembali (*reopen*) dengan alasan wajib.
   - **Tracking Disposisi Ditmawa (Khusus Sekum):** status disposisi kampus (belum dikirim -> diserahkan -> diteliti -> disetujui / minta perbaikan -> selesai), nomor agenda kampus & catatan tindak lanjut.
   - **Arsip Persuratan:** daftar surat selesai/arsip dengan filter kabinet, jenis tujuan (internal/eksternal), & pencarian.
2. **Manajemen Keuangan, Pengajuan Dana (RAB), Pencairan Termin & Buku Kas**
   - **Pengajuan Dana (RAB):** keperluan pengajuan, unit/proker pengaju, nominal total diajukan, rincian pos kebutuhan biaya (uraian & nominal per baris), unggahan/tautan dokumen proposal RAB.
   - **Review & Pencairan (Khusus Bendum):** nominal disetujui (dapat disesuaikan), catatan review, setujui/revisi/tolak, pembagian pencairan per termin (nomor termin, nominal termin, **wajib unggah file bukti transfer** saat mencairkan -> otomatis mencatat pengeluaran di Buku Kas Pusat), dan tombol resmi **Tandai Tuntas (`settled`)** setelah semua termin dikonfirmasi & rekonsiliasi selesai.
   - **Konfirmasi Penerimaan (Unit/Proker):** tombol konfirmasi dana diterima per termin -> mengubah status pengajuan menjadi cair penuh (`fully_disbursed`) sebelum ditandai `settled` oleh Bendum.
   - **Buku Kas & Transaksi:** tanggal, jenis (pemasukan / pengeluaran / transfer), kategori, nominal, uraian, akun kas sumber & tujuan, nomor referensi, status (draf/tercatat), **wajib unggah file bukti nota/transfer**.
   - **Monitoring Pendapatan Agregat & Rekonsiliasi:** agregat pendapatan tiket terbayar & medpart berbayar terverifikasi (tanpa data pribadi peserta), pembanding dengan total setoran internal yang sudah masuk kas pusat, dan tombol Bendum untuk mencatat **Setoran Internal ke Kas**.
   - **Laporan Keuangan & Kas Unit:** ringkasan pemasukan, pengeluaran, saldo bersih, serapan anggaran per bidang/unit, ekspor CSV & cetak laporan.
3. **Manajemen Event, Tiket & Presensi**
   - **Pengelolaan Event:** judul, deskripsi, kategori gratis/berbayar, visibilitas publik/internal, jadwal mulai–selesai, lokasi, unggahan gambar poster, unggahan gambar QRIS, syarat publik, tautan ke proker & kalender.
   - **Manajemen Jenis Tiket:** nama tier tiket, deskripsi, harga, total kuota, kuota dipesan, kuota terjual, waktu mulai & selesai penjualan, status (draf / terjadwal / buka / tutup / habis).
   - **Verifikasi Pembayaran Tiket (Panitia/Organizer — Bukan Bendum):** daftar pendaftar menunggu verifikasi, tampilan file bukti bayar QRIS, tombol setujui (otomatis terbitkan e-tiket & perbarui kuota) atau tolak (wajib isi alasan penolakan, kuota dikembalikan).
   - **Peserta & Riwayat Kirim Email Tiket:** daftar peserta & token tiket, status kehadiran, log status pengiriman email e-tiket, jumlah percobaan kirim, tombol kirim ulang email.
   - **Presensi Check-in (QR Scanner & Manual):** pindai QR/kode token atau cari NIM/nama, catat status hadir, waktu hadir, petugas operator, metode check-in (scan QR / manual), catatan operator opsional, tombol batalkan hadir (reset), rekap daftar hadir & laporan penjualan/kehadiran acara.
4. **Document Center & LPJ 7-Bab**
   - **Document Center:** judul dokumen, kategori (Proposal / Surat / LPJ / Dokumentasi / Lainnya), proker terkait, status (draf/aktif/arsip), unggahan file dokumen, dan **riwayat versi dokumen** (nomor versi, file tiap versi, pengunggah, waktu pembaruan).
   - **LPJ 7-Bab Terintegrasi:** proker terkait, judul LPJ, 7 bagian naratif (1. Identitas Proker, 2. Ringkasan Kegiatan, 3. Pelaksanaan, 4. Peserta & Kehadiran *auto-sync presensi*, 5. Ringkasan Keuangan *auto-sync RAB/kas*, 6. Dokumentasi, 7. Evaluasi & Kesimpulan), simpan draf / ajukan review, catatan reviewer & pengesahan/minta revisi oleh Reviewer LPJ sesuai kebijakan Admin (*Bendum selalu Read-Only*).

---

## 1.8 Modul 7 Paket Layanan Khusus (All-in-One per Kompartemen) + CMS

1. **Paket 1 — Database Kader & Verifikasi Pencocokan NIM (`cadres`)**
   - Input/impor daftar NIM resmi lulusan DPO (NIM, nama, angkatan DPO, program studi, nomor e-KTA opsional) -> otomatis menandai akun mahasiswa terdaftar yang NIM-nya cocok sebagai *Menunggu Konfirmasi*.
   - Antrean konfirmasi **"Jadikan Akun Kader"** / Tolak -> mengaktifkan status Kader Terverifikasi, menerbitkan nomor e-KTA, dan mengirim notifikasi.
   - CRUD lengkap Database Kader & inspeksi Rekam Jejak 7-Tab kader.
2. **Paket 2 — Kader Berprestasi (`achievements`)**
   - Tambah/edit/hapus/publish prestasi kader: judul prestasi, daftar kader peraih (mendukung multi-kader/tim), tingkat, tahun, kategori, gelar medali, penyelenggara, nomor sertifikat, unggahan dokumentasi/sertifikat, deskripsi, status (draf/review/terpublikasi).
3. **Paket 3 — Media Partner (`medpart`)**
   - Konfigurasi paket Medpart (nama paket, tipe gratis/berbayar, harga, daftar benefit, syarat ketentuan, gambar QRIS, status aktif).
   - Review pengajuan masuk & verifikasi file bukti bayar (catatan reviewer, setujui / minta revisi / tolak).
   - Meja Tayang Publikasi Manual (tandai sudah tayang / batal tayang beserta waktu publikasi).
4. **Paket 4 — Berita & Artikel Organisasi (`articles`) + CMS Homepage & Media Library**
   - Redaksi berita (judul, slug, kategori, gambar sampul, ringkasan, isi artikel, estimasi waktu baca, status draf/review/terpublikasi/arsip).
   - Editor konten Beranda (lencana hero, judul utama, subjudul, tombol aksi utama & sekunder, kutipan unggulan, slide hero).
   - Media Library (judul aset, unggahan gambar, tag kategori, waktu unggah, salin tautan).
5. **Paket 5 — Kotak Suara Privat (`feedback`)**
   - Inbox tertutup aspirasi masuk (kode resi, kategori, judul, pesan, identitas opsional terlindungi), triage status 5 tahap kanonik, disposisi ke unit/kompartemen berwenang, dan catatan tindak lanjut internal.
6. **Paket 6 — Kurasi Bisnis Kader (`businesses`)**
   - Daftar pengajuan bisnis kader, pemeriksaan detail & kontak publik, catatan kurasi internal, serta **2 kontrol terpisah**: keputusan kelayakan kurasi (sedang dikurasi / perlu revisi / lolos kurasi / ditolak) dan keputusan penayangan publik (belum tayang / tayang publik / diarsipkan — hanya boleh tayang jika lolos kurasi).
7. **Paket 7 — Database Perusahaan, Sponsor & Mitra (`companies`)**
   - Tambah/edit/hapus perusahaan (nama, kategori Sponsor/Mitra Strategis/Media Partner/Vendor, industri, status relasi Penjajakan/Aktif/Selesai, kontak resmi publik, **nama & kontak PIC privat** yang tersembunyi untuk non-pemilik layanan), serta pencatatan riwayat interaksi & kerja sama lintas proker (tanggal, nama proker, catatan negosiasi/hasil).

---

## 1.9 Kebutuhan Data Berdasarkan Role / Master Jabatan

| Role / Master Jabatan | Data yang Dibaca (Scope Read) | Data yang Dibuat / Diubah (Scope Write) |
|---|---|---|
| **Pengunjung Publik** | Profil organisasi, kabinet, struktur, proker terpublikasi, agenda publik & sisa kuota tiket, berita, bisnis & prestasi terpublikasi, paket medpart, status pendaftaran/tiket sendiri (via kode/NIM+OTP), status medpart sendiri (via kode tracking). | Pendaftaran tiket & unggah bukti bayar QRIS, pengajuan medpart publik, kiriman Kotak Suara privat. |
| **Mahasiswa Umum** | Semua data publik + profil sendiri, tiket & pendaftaran sendiri, riwayat check-in & e-sertifikat sendiri, notifikasi sendiri, info roster proker sendiri (jika pernah ikut). | Edit profil sendiri (kecuali NIM), ubah kata sandi & preferensi keamanan, tandai baca notifikasi. |
| **Kader Biasa (Non-Pengurus)** | Semua data Mahasiswa + pengumuman internal kader, e-KTA & jenjang kader sendiri, riwayat jabatan lintas kabinet & kepanitiaan sendiri, daftar bisnis milik sendiri & catatan kurasinya. | Semua aksi Mahasiswa + tambah/edit bisnis milik sendiri & ajukan kurasi bisnis. |
| **Pengelola Proker Murni** | Semua data Kader + Workspace **hanya** untuk proker yang ditugaskan (progres, roster, task, event, surat, RAB, transaksi kas proker, dokumen, LPJ, audit proker) + direktori Sponsor & Mitra (tanpa kontak PIC privat). | Edit info/logo proker, catat progres naratif, kelola task & roster panitia, buat & kelola event/tiket/verifikasi bayar/presensi proker, ajukan surat & RAB proker, konfirmasi terima dana termin, catat kas proker + bukti, unggah dokumen & susun/submit LPJ proker. |
| **Staff Kompartemen** | Semua data Kader + Workspace kompartemen tempat ia aktif + proker di kompartemennya + direktori Sponsor & Mitra + **penuh pada Paket Layanan Khusus milik kompartemennya**. | Catat pleno/kalender unit, bantu scan presensi, ajukan surat/RAB unit, dan **CRUD + review/verifikasi/publish penuh** pada Paket Layanan Khusus yang ditugaskan Admin ke kompartemennya. |
| **Kepala Kompartemen (Kakom)** | Semua data Staff Kompartemen + daftar kader terverifikasi untuk penunjukan Staff & Manager + seluruh data proker di bawah kompartemennya. | **Tunjuk & cabut Staff Kompartemen via NIM**, **buat proker**, **tunjuk & cabut Manager Proker via NIM**, kelola penuh proker/event/pleno/kalender unit, **tutup & arsipkan proker**, serta kelola penuh Paket Layanan Khusus milik kompartemennya. |
| **Kepala Bidang (Kabid)** | Monitoring seluruh kompartemen, proker, surat, keuangan, dokumen/LPJ, event, dan layanan khusus milik kompartemen di bawah bidangnya (dominan Read-Only) + Sponsor & Mitra (RO). | Ajukan surat tingkat bidang, buat/kelola jadwal kalender bidang, edit deskripsi profil bidang. |
| **Bendahara Umum (Bendum)** | Seluruh RAB, termin pencairan, buku kas pusat & unit, laporan fiskal, rekap agregat pendapatan tiket & medpart (tanpa PII peserta), serta Bab 5 keuangan LPJ (Read-Only). | Review, sesuaikan nominal, setujui/revisi/tolak RAB; cairkan termin + bukti transfer; **tandai tuntas (`settled`)**; catat transaksi kas & **setoran internal** + bukti; buat jadwal kalender & ekspor laporan keuangan. *(Dilarang approve LPJ & verifikasi tiket peserta).* |
| **Sekretaris Umum (Sekum)** | Tabel daftar surat masuk seluruh kabinet (internal/eksternal), disposisi Ditmawa, arsip dokumen & LPJ seluruh kabinet, struktur kabinet, serta pantau Database Kader, Berita & Kotak Suara (Read-Only). | Review & centang/kelola ceklis kebutuhan isi surat, minta revisi/setujui/selesaikan/tolak surat, update status Ditmawa, reopen surat + alasan wajib, kelola dokumen & kalender, serta **review/sahkan LPJ** *(jika kebijakan Admin mengizinkan)*. |
| **Pimpinan Kabinet** *(Ketum, Waketum, Sekjen)* | Monitoring penuh lintas seluruh kabinet (semua bidang, kompartemen, proker, surat, kas, event, dokumen, laporan kinerja, dan ke-7 Layanan Khusus — Read-Only). | Kelola kalender organisasi, serta **review/sahkan LPJ** *(jika kebijakan Admin mengizinkan)*. *(Tidak mengambil alih approve surat Sekum, cairkan dana Bendum, atau penunjukan Manager oleh Kakom).* |
| **Admin Sistem** | Seluruh kabinet (aktif & arsip), seluruh akun pengguna & rekam jejak 7-tab, struktur, master jabatan, distribusi 7 layanan, hak akses admin, dan seluruh Audit Log sistem. | Buat/edit/arsipkan kabinet; CRUD bidang, kompartemen & master jabatan; tempatkan BPH/Kabid/Kakom via NIM; koreksi NIM terkunci & status akun; verifikasi kader & e-KTA; atur distribusi 7 Layanan Khusus & kebijakan Reviewer LPJ; grant/revoke `Admin Sistem`. |

---

# BAGIAN 2 — ANALISIS STORAGE CLOUDFLARE R2 (1 BUCKET vs 2 BUCKET)

## 2.1 Keputusan Arsitektur: **Gunakan 2 Bucket (1 Public + 1 Private)**

Apakah cukup 1 bucket atau lebih baik beberapa bucket?
**Rekomendasi kuat: 2 Bucket (`hipmi-public-media` dan `hipmi-private-vault`)** — **BUKAN** 1 bucket dan **BUKAN** belasan bucket per modul.

| Kriteria | Opsi A: 1 Bucket (Semua Public) | Opsi B: 1 Bucket (Semua Private) | **Opsi C: 2 Bucket (1 Public + 1 Private) — REKOMENDASI** |
|---|---|---|---|
| **Biaya Cloudflare R2** | Gratis hingga 10 GB, \$0 egress | Gratis hingga 10 GB, \$0 egress | **Sama persis** (R2 tidak memungut biaya per bucket; kuota 10 GB & \$0 egress dihitung per akun!) |
| **Keamanan Data Sensitif** | **BAHAYA** — Bukti transfer QRIS, bukti pencairan Bendum, proposal RAB & surat internal bisa diakses publik bila URL bocor | Aman | **Sangat Aman (Defense-in-Depth)** — Bucket privat tidak punya akses publik sama sekali; hanya bisa dibuka lewat **Presigned URL berbatas waktu (5–15 menit)** setelah API memverifikasi session & role Supabase |
| **Performa & SEO Web Publik** | Cepat (CDN) | **Lambat & boros server** — setiap buka beranda/berita/katalog bisnis harus tanda tangani URL dulu atau proxy lewat Next.js | **Sangat Cepat** — Bucket publik langsung terhubung ke Custom Domain CDN (`media.hipmitelkom.org`) dengan cache browser/edge penuh, nol beban server |
| **Kompleksitas Maintenance** | Sederhana | Sedang | **Sederhana** — cukup 2 variabel env (`R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`) & 1 helper upload/sign di backend |

## 2.2 Inventaris Lengkap Berkas & Pemetaan Folder (Object Key Prefix)

### Bucket 1: `hipmi-public-media` (Public Read via Cloudflare CDN)
Semua gambar/aset yang memang ditampilkan ke pengunjung umum:

| Jenis Berkas | Prefix Key di R2 | Format & Batas Ukuran | Diunggah Oleh |
|---|---|---|---|
| Avatar Pengguna & Foto Resmi Ketum/Waketum/Pengurus | `avatars/{user_id}/{uuid}.webp` | JPG/PNG/WebP · maks 2 MB | User / Admin / CMS |
| Logo Kabinet, Elemen Mindmap Logo & Ikon 3D Bidang | `branding/cabinets/{cabinet_id}/{uuid}.png` | PNG/SVG/WebP · maks 3 MB | Admin Sistem |
| Logo & Cover Program Kerja | `projects/{project_id}/logo-{uuid}.webp` | JPG/PNG/WebP · maks 3 MB | Kakom / Pengelola Proker |
| Poster Event Publik & Gambar QRIS Pembayaran | `events/{event_id}/{poster\|qris}-{uuid}.webp` | JPG/PNG/WebP · maks 5 MB | Kakom / Pengelola Proker |
| Gambar Cover Berita & Artikel | `cms/articles/{article_id}/{uuid}.webp` | JPG/PNG/WebP · maks 3 MB | Unit Pengelola `articles` |
| Aset CMS Media Library & Banner Homepage | `cms/library/{year}/{uuid}.webp` | JPG/PNG/WebP · maks 5 MB | Unit Pengelola `articles` |
| Gambar QRIS Paket Media Partner & Poster Medpart Terpublikasi | `cms/medpart/{packages\|published}/{uuid}.webp` | JPG/PNG/WebP · maks 5 MB | Unit Pengelola `medpart` |
| Foto / Logo Bisnis Kader | `businesses/{business_id}/{uuid}.webp` | JPG/PNG/WebP · maks 3 MB | Kader Pemilik / Unit `businesses` |
| Dokumentasi / Sertifikat Prestasi Kader | `achievements/{achievement_id}/{uuid}.{webp\|pdf}` | JPG/PNG/WebP/PDF · maks 5 MB | Unit Pengelola `achievements` |

### Bucket 2: `hipmi-private-vault` (Private — Akses Hanya via Presigned URL Berotorisasi)
Semua berkas finansial, administrasi internal, dan dokumen verifikasi sensitif:

| Jenis Berkas | Prefix Key di R2 | Format & Batas Ukuran | Siapa Boleh Mengakses (Signed URL) |
|---|---|---|---|
| Bukti Transfer Pembayaran Tiket Peserta | `tickets/payment-proofs/{event_id}/{reservation_id}.{jpg\|png\|pdf}` | JPG/PNG/PDF · maks 5 MB | Panitia/Organizer Event & Kakom terkait |
| Bukti Transfer & Poster Mentah Pengajuan Medpart | `medpart/submissions/{submission_id}/{poster\|proof}.{jpg\|png\|pdf}` | JPG/PNG/PDF · maks 10 MB | Unit Pengelola `medpart`, Bendum (bukti bayar), Top Mgmt |
| Berkas Draf & Surat Resmi Organisasi (Umum & Ditmawa) | `correspondence/{cabinet_id}/{request_id}/{uuid}.pdf` | PDF/DOCX · maks 10 MB | Pengaju, Sekum, Kakom/Kabid terkait, Top Mgmt |
| Dokumen Proposal / RAB Pengajuan Dana | `finance/proposals/{cabinet_id}/{fund_request_id}/{uuid}.pdf` | PDF/XLSX · maks 10 MB | Pengaju, Bendum, Kakom/Kabid terkait, Top Mgmt |
| Bukti Transfer Pencairan Termin Bendum | `finance/disbursements/{fund_request_id}/tranche-{n}-{uuid}.{jpg\|png\|pdf}` | JPG/PNG/PDF · maks 5 MB | Bendum, Pengaju/Unit penerima, Top Mgmt |
| Bukti Nota / Struk Transaksi Buku Kas & Setoran Internal | `finance/transactions/{cabinet_id}/{tx_id}.{jpg\|png\|pdf}` | JPG/PNG/PDF · maks 5 MB | Bendum, Unit pemilik kas, Top Mgmt |
| Berkas Repositori Dokumen Organisasi & Versinya | `documents/{cabinet_id}/{document_id}/v{version}-{uuid}.pdf` | PDF/DOCX/XLSX/ZIP · maks 20 MB | Pengurus sesuai scope unit/proker |
| Lampiran Pendukung LPJ 7-Bab | `lpj/{cabinet_id}/{lpj_id}/{uuid}.pdf` | PDF/ZIP · maks 20 MB | Pengelola Proker, Kakom, Kabid, Reviewer LPJ, Bendum (RO) |

> **Pola Upload Aman (Direct-to-R2 Presigned PUT):** Browser meminta izin ke `POST /api/v1/storage/presign-upload` (validasi auth, role, MIME, ukuran file) -> backend mengembalikan URL upload R2 berbatas waktu 2 menit -> browser upload langsung ke R2 -> backend hanya menyimpan `object_key` & metadata ke Supabase (bebas limit payload body Vercel/Next.js!).

---

# BAGIAN 3 — RANCANGAN ERD & SKEMA TABEL DATABASE SUPABASE (POSTGRESQL)

## 3.1 Enum Kanonik PostgreSQL (`snake_case` Bahasa Inggris)

Seluruh enum terkunci sesuai Keputusan Final Arsitektur:
- `account_status_enum`: `active`, `verification_pending`, `inactive`, `suspended`
- `cadre_status_enum`: `not_verified`, `candidate`, `pending_verification`, `verified`, `rejected`
- `base_role_enum`: `mahasiswa`, `kader`, `staff`, `kakom`, `kabid`, `ketum`, `waketum`, `sekjen`, `sekum`, `bendum`, `system_admin`
- `position_level_enum`: `BPH`, `Bidang`, `Kompartemen`, `Staff`
- `cabinet_status_enum`: `active`, `archived`
- `assignment_status_enum`: `active`, `ended`
- `special_service_key_enum`: `cadres`, `achievements`, `medpart`, `articles`, `feedback`, `businesses`, `companies`
- `lpj_reviewer_scope_enum`: `top_management`, `sekum`, `both`
- `project_operational_status_enum`: `draft`, `planned`, `ongoing`, `post_event`, `cancelled`, `archived`
- `project_publication_status_enum`: `unpublished`, `draft`, `review`, `published`
- `manager_assignment_status_enum`: `active`, `ended`, `revoked`
- `roster_access_level_enum`: `Manager`, `Member`
- `task_status_enum`: `To Do`, `In Progress`, `Blocked`, `Done`
- `calendar_category_enum`: `Rapat`, `Pleno`, `Event Formal`, `Main Event Proker`, `Lainnya`
- `visibility_enum`: `public`, `internal`
- `event_category_enum`: `gratis`, `berbayar`
- `event_status_enum`: `draft`, `published`, `ongoing`, `completed`, `cancelled`, `archived`
- `ticket_type_status_enum`: `draft`, `scheduled`, `open`, `closed`, `sold_out`
- `registration_status_enum`: `registered`, `reserved`, `expired`, `pending_verification`, `approved`, `confirmed`, `cancelled`, `rejected`, `issued`, `checked_in`, `absent`
- `payment_status_enum`: `not_required`, `unpaid`, `pending_verification`, `paid`, `rejected`, `failed`, `expired`
- `checkin_method_enum`: `qr_scan`, `manual`
- `correspondence_scope_enum`: `internal`, `external`
- `correspondence_routing_enum`: `Surat Umum`, `Untuk Ditmawa`
- `correspondence_status_enum`: `draft`, `submitted`, `in_review`, `revision_needed`, `approved`, `completed`, `rejected`, `reopened`, `archived`
- `ditmawa_status_enum`: `not_required`, `not_dispatched`, `submitted_to_ditmawa`, `under_review_ditmawa`, `approved_by_ditmawa`, `revision_requested`, `completed`
- `fund_request_status_enum`: `draft`, `submitted`, `in_review`, `revision_needed`, `approved`, `partially_disbursed`, `fully_disbursed`, `settled`, `rejected`
- `disbursement_status_enum`: `pending`, `transferred`, `confirmed`, `disputed`
- `finance_tx_type_enum`: `income`, `expense`, `transfer`
- `finance_tx_status_enum`: `draft`, `pending_confirmation`, `posted`, `rejected`
- `document_category_enum`: `Proposal`, `Surat`, `LPJ`, `Dokumentasi`, `Lainnya`
- `document_status_enum`: `draft`, `active`, `archived`
- `lpj_status_enum`: `draft`, `submitted`, `in_review`, `revision_needed`, `approved`, `rejected`, `archived`
- `business_review_status_enum`: `draft`, `in_review`, `revision_needed`, `approved`, `rejected`
- `business_publication_status_enum`: `unpublished`, `draft`, `published`, `archived`
- `company_category_enum`: `Sponsor`, `Mitra Strategis`, `Media Partner`, `Vendor`
- `company_relation_status_enum`: `Penjajakan`, `Aktif`, `Selesai`
- `article_status_enum`: `draft`, `review`, `published`, `archived`
- `achievement_level_enum`: `Universitas`, `Regional`, `Nasional`, `Internasional`
- `achievement_status_enum`: `draft`, `review`, `published`
- `medpart_package_type_enum`: `Gratis`, `Berbayar`
- `medpart_status_enum`: `submitted`, `payment_pending`, `payment_verified`, `pending_review`, `revision_needed`, `approved`, `rejected`, `published`
- `feedback_category_enum`: `Aspirasi`, `Kritik`, `Saran`, `Pertanyaan`
- `feedback_status_enum`: `submitted`, `under_review`, `routed_to_unit`, `in_progress`, `closed`

---

## 3.2 Entity Relationship Diagram (ERD)

Agar terbaca jernih tanpa garis kusut, ERD dibagi menjadi **3 peta domain terhubung** (total **43 tabel relasional** + `auth.users` bawaan Supabase):

### ERD 1 — Identitas, Akademik, Kabinet, Struktur, Penempatan & Layanan Khusus
```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1 supabase auth"
  faculties ||--o{ study_programs : "has"
  faculties ||--o{ profiles : "belongs to"
  study_programs ||--o{ profiles : "enrolled in"
  cadre_registry o|--o| profiles : "auto-match NIM"

  cabinets ||--o{ fields : "has"
  cabinets ||--o{ compartments : "has"
  cabinets ||--o{ master_positions : "defines"
  cabinets ||--o{ cabinet_assignments : "tracks"
  cabinets ||--|| cabinet_policies : "configures"
  cabinets ||--o{ cabinet_service_assignments : "distributes 7 services"
  cabinets ||--o{ cabinet_leadership_profiles : "ketum & waketum"

  fields ||--o{ compartments : "contains"
  profiles ||--o{ cabinet_assignments : "holds position"
  master_positions ||--o{ cabinet_assignments : "uses"
  fields o|--o{ cabinet_assignments : "scoped to field"
  compartments o|--o{ cabinet_assignments : "scoped to comp"
  compartments ||--o{ cabinet_service_assignments : "owns service"
  profiles o|--o{ cabinet_leadership_profiles : "ketum or waketum"
```

### ERD 2 — Workspace Proker, Kalender, Event/Ticketing, Persuratan, Keuangan, Dokumen & LPJ
```mermaid
erDiagram
  compartments ||--o{ projects : "owns"
  fields ||--o{ projects : "monitors"
  cabinets ||--o{ projects : "period"

  projects ||--o{ project_managers : "assigned by Kakom"
  profiles ||--o{ project_managers : "manages"
  projects ||--o{ project_roster : "committee"
  profiles o|--o{ project_roster : "optional link"
  projects ||--o{ project_progress_notes : "narrative updates"
  projects ||--o{ project_tasks : "task board"
  compartments ||--o{ pleno_notes : "unit pleno"
  calendar_events o|--o{ pleno_notes : "synced schedule"

  projects o|--o{ events : "hosts"
  calendar_events o|--o| events : "linked agenda"
  events ||--o{ event_ticket_types : "tiers"
  events ||--o{ ticket_reservations : "registrations"
  event_ticket_types ||--o{ ticket_reservations : "reserves quota"
  ticket_reservations ||--o| issued_tickets : "issues e-ticket"
  issued_tickets ||--o{ ticket_delivery_logs : "email logs"

  projects o|--o{ correspondence_requests : "letters"
  correspondence_requests ||--o{ correspondence_checklists : "sekum checklist"

  projects o|--o{ fund_requests : "RAB"
  fund_requests ||--o{ fund_request_items : "line items"
  fund_requests ||--o{ fund_disbursement_tranches : "tranches"
  fund_disbursement_tranches o|--o| finance_transactions : "auto-posts expense"
  projects o|--o{ finance_transactions : "project ledger"

  projects o|--o{ documents : "files"
  documents ||--o{ document_versions : "version history"
  projects ||--o| lpj_reports : "7-section LPJ"
```

### ERD 3 — 7 Layanan Khusus (Bisnis, Mitra, Berita, Prestasi, Medpart, Kotak Suara), CMS & Sistem
```mermaid
erDiagram
  profiles ||--o{ cadre_businesses : "owns business"
  company_partners ||--o{ partnership_histories : "tracks deals"
  projects o|--o{ partnership_histories : "related project"

  profiles ||--o{ articles : "authors"
  achievements ||--o{ achievement_cadres : "multi-cadre pivot"
  profiles ||--o{ achievement_cadres : "awarded to"

  medpart_packages o|--o{ medpart_submissions : "selected package"
  compartments o|--o{ feedback_submissions : "routed unit"

  profiles ||--o{ media_assets : "uploads"
  profiles o|--o{ notifications : "receives"
  profiles o|--o{ activity_logs : "performs"
  profiles ||--o{ audit_logs : "audited actor"
```

---

## 3.3 Rincian Skema 43 Tabel Supabase PostgreSQL

### Grup A — Akademik, Pengguna & Verifikasi Kader (4 Tabel)
| # | Nama Tabel | Kolom Utama & Relasi | Constraint & Index Kunci |
|---|---|---|---|
| 1 | `faculties` | `id (uuid PK)`, `code (text)`, `name (text)`, `created_at` | `UNIQUE(code)` |
| 2 | `study_programs` | `id (uuid PK)`, `faculty_id (FK -> faculties)`, `code (text)`, `name (text)` | `UNIQUE(faculty_id, code)` |
| 3 | `profiles` | `id (uuid PK, FK -> auth.users ON DELETE CASCADE)`, `name`, `email`, `nim`, `phone`, `faculty_id (FK)`, `study_program_id (FK)`, `batch_year`, `avatar_key (R2 public)`, `account_status`, `cadre_status`, `cadre_level (smallint 1-3)`, `member_id (e-KTA)`, `is_system_admin (bool default false)`, `notif_in_app (bool)`, `notif_email (bool)`, `notif_event (bool)`, `two_factor_enabled (bool)`, `created_at`, `updated_at` | `UNIQUE(email)`, `UNIQUE(nim)` *(partial where nim is not null)*, `UNIQUE(member_id)` *(partial)*; Trigger otomatis saat `auth.users` signup |
| 4 | `cadre_registry` | `id (uuid PK)`, `nim`, `name`, `study_program`, `batch_year`, `cohort_label`, `preset_member_id`, `matched_profile_id (FK -> profiles nullable)`, `imported_by (FK -> profiles)`, `imported_at` | `UNIQUE(nim)` (case-insensitive index `lower(nim)`) |

### Grup B — Kabinet, Struktur, Master Jabatan & Penempatan Berjenjang (8 Tabel)
| # | Nama Tabel | Kolom Utama & Relasi | Constraint & Index Kunci |
|---|---|---|---|
| 5 | `cabinets` | `id (uuid PK)`, `name`, `period_label`, `logo_key (R2 public)`, `philosophy`, `vision`, `mission (jsonb array)`, `logo_mindmap_items (jsonb)`, `period_start (date)`, `period_end (date)`, `status (cabinet_status_enum)`, `created_at`, `archived_at` | Partial unique index: maksimal 1 kabinet `status = 'active'` *(opsional sesuai kebijakan)* |
| 6 | `cabinet_leadership_profiles` | `id (uuid PK)`, `cabinet_id (FK -> cabinets)`, `profile_id (FK -> profiles nullable)`, `leader_role (text CHECK IN ('ketum', 'waketum'))`, `display_name`, `role_title`, `sub_role`, `tag`, `faculty_name`, `study_program_name`, `photo_key (R2 public)`, `is_full_body_photo (bool default false)`, `quote`, `duties (jsonb array)`, `achievements (jsonb array)`, `official_email`, `linkedin_url`, `updated_by (FK -> profiles)`, `updated_at` | **`UNIQUE(cabinet_id, leader_role)`** — tepat 1 profil Ketua Umum (`ketum`) dan 1 profil Wakil Ketua Umum (`waketum`) per kabinet, tersimpan penuh di database |
| 7 | `fields` | `id (uuid PK)`, `cabinet_id (FK -> cabinets)`, `code`, `name`, `description`, `mandate`, `focus_areas (jsonb)`, `theme_color`, `icon_key (R2 public)`, `sort_order`, `created_at` | `UNIQUE(cabinet_id, code)` |
| 8 | `compartments` | `id (uuid PK)`, `cabinet_id (FK -> cabinets)`, `field_id (FK -> fields ON DELETE RESTRICT)`, `code`, `name`, `description`, `sort_order`, `created_at` | `UNIQUE(cabinet_id, code)` |
| 9 | `master_positions` | `id (uuid PK)`, `cabinet_id (FK -> cabinets)`, `title`, `base_role (base_role_enum)`, `level (position_level_enum)`, `description`, `created_at` | `UNIQUE(cabinet_id, title)` |
| 10 | `cabinet_assignments` | `id (uuid PK)`, `user_id (FK -> profiles)`, `cabinet_id (FK -> cabinets)`, `master_position_id (FK -> master_positions)`, `base_role (base_role_enum)`, `position_title`, `field_id (FK -> fields nullable)`, `compartment_id (FK -> compartments nullable)`, `assigned_by (FK -> profiles)`, `sk_number`, `status (assignment_status_enum)`, `started_at`, `ended_at` | `INDEX(user_id, cabinet_id, status)`, `INDEX(compartment_id, base_role, status)`; Check constraint: jika `base_role='kabid'` wajib `field_id`, jika `base_role IN ('kakom','staff')` wajib `compartment_id` |
| 11 | `cabinet_service_assignments` | `id (uuid PK)`, `cabinet_id (FK -> cabinets)`, `service_key (special_service_key_enum)`, `compartment_id (FK -> compartments)`, `updated_by (FK -> profiles)`, `updated_at` | **`UNIQUE(cabinet_id, service_key)`** — memastikan tiap dari 7 layanan tepat dimiliki 1 Kompartemen per kabinet |
| 12 | `cabinet_policies` | `cabinet_id (uuid PK, FK -> cabinets)`, `lpj_reviewer_scope (lpj_reviewer_scope_enum default 'both')`, `ticket_reservation_ttl_sec (int default 180)`, `updated_by (FK -> profiles)`, `updated_at` | 1-to-1 per kabinet *(tanpa konfigurasi nomor surat)* |

### Grup C — Workspace, Program Kerja 360 & Pleno (6 Tabel)
| # | Nama Tabel | Kolom Utama & Relasi | Constraint & Index Kunci |
|---|---|---|---|
| 13 | `projects` | `id (uuid PK)`, `cabinet_id (FK)`, `field_id (FK)`, `compartment_id (FK)`, `name`, `purpose`, `description`, `start_date (date)`, `main_event_date (date nullable)`, `target_date (date nullable)`, `hide_main_event_date_public (bool default false)`, `location`, `logo_key (R2 public nullable)`, `cover_key (R2 public nullable)`, `tag`, `operational_status`, `publication_status`, `created_by (FK -> profiles)`, `closed_by (FK -> profiles nullable)`, `closed_at`, `created_at`, `updated_at` | Check constraint DB: `NOT ((operational_status = 'ongoing' OR publication_status = 'published') AND logo_key IS NULL)` — menjamin aturan wajib logo hingga level DB! |
| 14 | `project_managers` | `id (uuid PK)`, `project_id (FK -> projects)`, `user_id (FK -> profiles)`, `assigned_by (FK -> profiles)`, `status (manager_assignment_status_enum)`, `assigned_at`, `ended_at` | Partial unique index `UNIQUE(project_id, user_id) WHERE status = 'active'` |
| 15 | `project_roster` | `id (uuid PK)`, `project_id (FK -> projects)`, `user_id (FK -> profiles nullable)`, `name`, `nim`, `role_title`, `access_level (roster_access_level_enum)`, `is_cadre (bool)`, `status (assignment_status_enum)`, `joined_at`, `ended_at` | `INDEX(project_id)`, `INDEX(user_id)`, `INDEX(nim)` |
| 16 | `project_progress_notes` | `id (uuid PK)`, `project_id (FK -> projects)`, `author_id (FK -> profiles)`, `stage`, `achievements`, `obstacles`, `plans`, `created_at` | `INDEX(project_id, created_at DESC)` |
| 17 | `project_tasks` | `id (uuid PK)`, `project_id (FK -> projects)`, `title`, `description`, `status (task_status_enum)`, `created_by (FK -> profiles)`, `created_at`, `updated_at` | `INDEX(project_id, status)` |
| 18 | `pleno_notes` | `id (uuid PK)`, `cabinet_id (FK)`, `compartment_id (FK -> compartments)`, `calendar_event_id (FK -> calendar_events nullable)`, `title`, `meeting_date (date)`, `leader_name`, `summary`, `decisions (jsonb)`, `follow_ups (jsonb)`, `deadline (date nullable)`, `created_by (FK -> profiles)`, `created_at` | `INDEX(compartment_id, meeting_date DESC)` |

### Grup D — Kalender, Event, Ticketing Publik & Presensi (7 Tabel)
| # | Nama Tabel | Kolom Utama & Relasi | Constraint & Index Kunci |
|---|---|---|---|
| 19 | `calendar_events` | `id (uuid PK)`, `cabinet_id (FK)`, `title`, `category (calendar_category_enum)`, `start_time (timestamptz)`, `end_time (timestamptz)`, `location`, `description`, `visibility`, `field_id (FK nullable)`, `compartment_id (FK nullable)`, `project_id (FK nullable)`, `owner_user_id (FK -> profiles)`, `created_at` | `INDEX(cabinet_id, start_time)` — mendukung query pengumuman hari ini `00.01 WIB` & deteksi bentrok lunak |
| 20 | `events` | `id (uuid PK)`, `cabinet_id (FK)`, `project_id (FK -> projects nullable)`, `calendar_event_id (FK -> calendar_events nullable)`, `title`, `description`, `organizer_unit`, `lead_organizer_user_id (FK -> profiles)`, `poster_key (R2 public)`, `qris_image_key (R2 public nullable)`, `category (event_category_enum)`, `schedule_start (timestamptz)`, `schedule_end (timestamptz)`, `location`, `public_terms`, `visibility`, `status (event_status_enum)`, `created_at`, `updated_at` | `INDEX(visibility, status, schedule_start)` |
| 21 | `event_ticket_types` | `id (uuid PK)`, `event_id (FK -> events)`, `name`, `description`, `price (bigint default 0)`, `quota_total (int)`, `quota_reserved (int default 0)`, `quota_sold (int default 0)`, `sales_start (timestamptz)`, `sales_end (timestamptz)`, `status (ticket_type_status_enum)` | Check constraint: `quota_reserved >= 0 AND quota_sold >= 0 AND (quota_reserved + quota_sold) <= quota_total` — anti-oversell atomik! |
| 22 | `ticket_reservations` | `id (uuid PK)`, `event_id (FK)`, `ticket_type_id (FK)`, `user_id (FK -> profiles nullable)`, `participant_name`, `participant_nim`, `participant_email`, `participant_phone`, `participant_faculty`, `participant_study_program`, `amount (bigint)`, `reservation_expires_at (timestamptz)`, `proof_object_key (R2 private nullable)`, `proof_file_name`, `proof_submitted_at`, `rejection_reason`, `verified_by (FK -> profiles nullable)`, `verified_at`, `payment_status`, `registration_status`, `created_at`, `updated_at` | `INDEX(event_id, payment_status)`, `INDEX(participant_nim)`, `INDEX(reservation_expires_at) WHERE registration_status = 'reserved'` (untuk cron/RPC auto-expire 180s) |
| 23 | `issued_tickets` | `id (uuid PK)`, `reservation_id (FK -> ticket_reservations UNIQUE)`, `event_id (FK)`, `ticket_type_id (FK)`, `ticket_token (text UNIQUE)`, `participant_name`, `participant_nim`, `participant_email`, `certificate_number (text UNIQUE nullable)`, `issued_at`, `is_checked_in (bool default false)`, `checked_in_at`, `check_in_operator_id (FK -> profiles nullable)`, `check_in_method (checkin_method_enum nullable)`, `check_in_notes` | `UNIQUE(ticket_token)`, `INDEX(event_id, is_checked_in)`, `INDEX(participant_nim)` |
| 24 | `ticket_delivery_logs` | `id (uuid PK)`, `ticket_id (FK -> issued_tickets)`, `recipient_email`, `status (sent \| failed)`, `attempts (int default 1)`, `last_error`, `sent_by (FK -> profiles nullable)`, `sent_at` | `INDEX(ticket_id, sent_at DESC)` |
| 25 | `public_ticket_otps` | `id (uuid PK)`, `nim`, `target_email`, `otp_hash`, `expires_at (timestamptz)`, `verified_at`, `attempt_count (int default 0)`, `created_at` | `INDEX(nim, created_at DESC)` — dikirim via **Brevo** ke `target_email` termasking (TTL 5 menit, rate limit resend 60 detik) |

### Grup E — Persuratan, Keuangan, Dokumen & LPJ (9 Tabel)
| # | Nama Tabel | Kolom Utama & Relasi | Constraint & Index Kunci |
|---|---|---|---|
| 26 | `correspondence_requests` | `id (uuid PK)`, `cabinet_id (FK)`, `project_id (FK nullable)`, `submitter_user_id (FK -> profiles)`, `unit_name`, `title`, `destination_scope (correspondence_scope_enum — 'internal' \| 'external')`, `destination_target (text — tujuan surat yang diketik pengaju)`, `event_name (text — nama event/kegiatan)`, `routing (correspondence_routing_enum default 'Surat Umum')`, `description`, `document_external_url (text — link Google Docs surat)`, `document_key (R2 private nullable — lampiran opsional)`, `status (correspondence_status_enum)`, `reviewer_user_id (FK nullable)`, `reviewer_notes`, `completed_at`, `ditmawa_status`, `ditmawa_notes`, `reopen_reason`, `created_at`, `updated_at` | **Tanpa kolom nomor surat di DB** · `INDEX(cabinet_id, status, created_at DESC)`, `INDEX(cabinet_id, destination_scope)` untuk tabel daftar surat masuk Sekum |
| 27 | `correspondence_checklists` | `id (uuid PK)`, `correspondence_id (FK -> correspondence_requests ON DELETE CASCADE)`, `item_label`, `is_checked (bool default false)`, `checked_by (FK nullable)`, `sort_order`, `checked_at` | `INDEX(correspondence_id, sort_order)` |
| 28 | `fund_requests` | `id (uuid PK)`, `cabinet_id (FK)`, `project_id (FK nullable)`, `submitter_user_id (FK -> profiles)`, `unit_name`, `purpose`, `requested_amount (bigint)`, `approved_amount (bigint nullable)`, `proposal_key (R2 private nullable)`, `proposal_external_url`, `disbursement_bank`, `disbursement_account_number`, `status (fund_request_status_enum)`, `reviewer_user_id (FK nullable)`, `reviewer_notes`, `settled_by (FK nullable)`, `settled_at`, `created_at`, `updated_at` | `INDEX(cabinet_id, status)`, `INDEX(project_id, status)` |
| 29 | `fund_request_items` | `id (uuid PK)`, `fund_request_id (FK -> fund_requests ON DELETE CASCADE)`, `description`, `amount (bigint)`, `sort_order` | `CHECK(amount > 0)` |
| 30 | `fund_disbursement_tranches` | `id (uuid PK)`, `fund_request_id (FK -> fund_requests ON DELETE CASCADE)`, `tranche_number (int)`, `amount (bigint)`, `disbursement_status`, `proof_object_key (R2 private nullable)`, `proof_file_name`, `transferred_by (FK nullable)`, `transferred_at`, `confirmed_by (FK nullable)`, `confirmed_at` | `UNIQUE(fund_request_id, tranche_number)` |
| 31 | `finance_transactions` | `id (uuid PK)`, `cabinet_id (FK)`, `field_id (FK nullable)`, `compartment_id (FK nullable)`, `project_id (FK nullable)`, `event_id (FK -> events nullable)`, `medpart_submission_id (FK -> medpart_submissions nullable)`, `tranche_id (FK -> fund_disbursement_tranches nullable)`, `tx_date (date)`, `type (finance_tx_type_enum)`, `category`, `amount (bigint)`, `description`, `source_account`, `destination_account`, `status (finance_tx_status_enum)`, `reference_code`, `proof_object_key (R2 private)`, `proof_file_name`, `recorded_by (FK -> profiles)`, `confirmed_by (FK -> profiles nullable)`, `confirmed_at`, `rejection_reason`, `created_at` | `CHECK(amount > 0)`, `INDEX(cabinet_id, tx_date DESC)`, `INDEX(status)` — mendukung alur 2 langkah **Setoran Internal** (`pending_confirmation` oleh Unit -> dikonfirmasi Bendum menjadi `posted`) |
| 32 | `documents` | `id (uuid PK)`, `cabinet_id (FK)`, `project_id (FK nullable)`, `uploader_user_id (FK -> profiles)`, `title`, `category (document_category_enum)`, `current_version (int default 1)`, `status (document_status_enum)`, `created_at`, `updated_at` | `INDEX(cabinet_id, category, status)` |
| 33 | `document_versions` | `id (uuid PK)`, `document_id (FK -> documents ON DELETE CASCADE)`, `version_number (int)`, `file_object_key (R2 private nullable)`, `external_url`, `change_notes`, `uploaded_by (FK -> profiles)`, `created_at` | `UNIQUE(document_id, version_number)` |
| 34 | `lpj_reports` | `id (uuid PK)`, `cabinet_id (FK)`, `project_id (FK -> projects UNIQUE)`, `submitter_user_id (FK -> profiles)`, `title`, `section_1_identity`, `section_2_summary`, `section_3_execution`, `section_4_attendance`, `section_5_finance`, `section_6_documentation`, `section_7_evaluation`, `attachment_key (R2 private nullable)`, `status (lpj_status_enum)`, `reviewer_user_id (FK nullable)`, `reviewer_notes`, `approved_at`, `created_at`, `updated_at` | `UNIQUE(project_id)` — 1 Proker memiliki 1 dokumen LPJ 7-bab kanonik |

### Grup F — 7 Layanan Khusus, CMS & Sistem Bersama (9 Tabel — total 43 tabel)
| # | Nama Tabel | Kolom Utama & Relasi | Constraint & Index Kunci |
|---|---|---|---|
| 35 | `cadre_businesses` | `id (uuid PK)`, `owner_user_id (FK -> profiles)`, `name`, `category`, `description`, `image_key (R2 public nullable)`, `products_services (jsonb)`, `contact_public`, `social_links (jsonb)`, `review_status`, `publication_status`, `reviewer_user_id (FK nullable)`, `reviewer_notes`, `published_at`, `created_at`, `updated_at` | Check constraint: `NOT (publication_status = 'published' AND review_status <> 'approved')` |
| 36 | `company_partners` | `id (uuid PK)`, `name`, `category (company_category_enum)`, `industry`, `official_contact`, `pic_private_name`, `pic_private_contact`, `relation_status`, `created_by (FK -> profiles)`, `created_at`, `updated_at` | API masking: `pic_private_*` hanya dikembalikan ke pemilik layanan `companies` & Top Management |
| 37 | `partnership_histories` | `id (uuid PK)`, `company_id (FK -> company_partners ON DELETE CASCADE)`, `project_id (FK -> projects nullable)`, `project_name_snapshot`, `interaction_date (date)`, `notes`, `recorded_by (FK -> profiles)`, `created_at` | `INDEX(company_id, interaction_date DESC)` |
| 38 | `articles` | `id (uuid PK)`, `title`, `slug (text UNIQUE)`, `excerpt`, `body`, `cover_key (R2 public nullable)`, `category`, `read_time_label`, `author_user_id (FK -> profiles)`, `author_name`, `status (article_status_enum)`, `published_at`, `created_at`, `updated_at` | `UNIQUE(slug)`, `INDEX(status, published_at DESC)` |
| 39 | `achievements` & `achievement_cadres` *(2 tabel)* | `achievements`: `id`, `title`, `category`, `level`, `year`, `medal_title`, `organizer`, `certificate_number`, `description`, `documentation_key (R2 public)`, `status`, `published_at`, `created_by` <br> `achievement_cadres`: `achievement_id (FK)`, `profile_id (FK nullable)`, `cadre_name_snapshot` | Pivot `PRIMARY KEY(achievement_id, profile_id)` mendukung prestasi tunggal maupun multi-kader/tim |
| 40 | `medpart_packages` & `medpart_submissions` *(2 tabel)* | `medpart_packages`: `id`, `name`, `type`, `price (bigint)`, `benefits (jsonb)`, `requirements`, `qris_image_key (R2 public)`, `qris_note`, `is_active` <br> `medpart_submissions`: `id`, `tracking_code (UNIQUE)`, `package_id (FK nullable)`, `applicant_name`, `organization`, `contact_email`, `contact_phone`, `event_name`, `package_type`, `package_name_snapshot`, `amount (bigint)`, `requested_publish_date (date)`, `poster_object_key (R2 private/public)`, `payment_proof_key (R2 private nullable)`, `status (medpart_status_enum)`, `reviewer_user_id (FK nullable)`, `reviewer_notes`, `published_at`, `created_at` | `UNIQUE(tracking_code)`, `INDEX(status, created_at DESC)` |
| 41 | `feedback_submissions` | `id (uuid PK)`, `receipt_code (text UNIQUE)`, `category (feedback_category_enum)`, `title`, `message`, `sender_name_optional`, `sender_contact_optional`, `status (feedback_status_enum default 'submitted')`, `routed_compartment_id (FK -> compartments nullable)`, `routed_unit_label`, `followup_notes`, `handled_by (FK nullable)`, `created_at`, `updated_at` | `UNIQUE(receipt_code)` — **RLS memblokir total akses publik untuk SELECT** (hanya INSERT publik) |
| 42 | `cms_site_settings` & `media_assets` *(2 tabel)* | `cms_site_settings`: `key (text PK — mis. 'homepage', 'about_history', 'kader_stages', 'benefits')`, `payload (jsonb)`, `updated_by (FK)`, `updated_at` <br> `media_assets`: `id (uuid PK)`, `title`, `object_key (R2 public)`, `tag`, `mime_type`, `size_bytes`, `uploaded_by (FK)`, `created_at` | Menghilangkan seluruh data hardcoded di Homepage & Tentang Kami |
| 43 | `notifications`, `activity_logs` & `audit_logs` *(3 tabel)* | `notifications`: `id`, `user_id (FK nullable)`, `category`, `title`, `message`, `source_route`, `is_read (bool)`, `created_at` <br> `activity_logs`: `id`, `actor_user_id (FK nullable)`, `actor_name`, `action`, `target`, `module`, `project_id (FK nullable)`, `created_at` <br> `audit_logs`: `id`, `actor_id (FK)`, `actor_name`, `action`, `resource_type`, `resource_id`, `before_state (jsonb)`, `after_state (jsonb)`, `created_at` | `audit_logs` bersifat **append-only** (RLS melarang UPDATE/DELETE bagi semua role) |

> **Catatan Hitungan Tabel:** 4 (Grup A) + 8 (Grup B) + 6 (Grup C) + 7 (Grup D) + 9 (Grup E) + 12 (Grup F — termasuk pivot & pasangan tabel) = **46 tabel relasional murni** (sangat bersih, 3NF, nol redundansi).

---

# BAGIAN 4 — PETA BLUEPRINT API TERPADU (ANTI-DOUBLE / SINGLE SOURCE OF TRUTH)

Prinsip utama: **1 entitas bisnis = 1 grup endpoint `/api/v1/*`** yang menangani seluruh tampilan (Admin, Organization, Workspace, Personal, maupun Publik) dengan **1 lapisan Policy Guard server-side** (`resolveServerPermissions(supabase, userId)`).

| # | Grup Endpoint (`/api/v1/...`) | Melayani Seluruh Screen Ini (Zero Duplicate API!) | Ringkasan Endpoint Utama |
|---|---|---|---|
| 1 | `/auth/*` & `/me` | `AUTH-01..06`, `PER-01..06`, `PER-12` | `POST /auth/register` *(auto-match NIM `cadre_registry`)* · `GET/PATCH /me/profile` *(NIM terkunci)* · `PATCH /me/preferences` · `GET /me/membership` *(e-KTA, `cabinet_assignments`, roster)* · `GET /me/permissions` |
| 2 | `/public/*` | `PUB-01..22` | `GET /public/homepage` · `GET /public/about` · `GET /public/cabinets` · `GET /public/projects` · `GET /public/events` · `GET /public/articles` · `GET /public/businesses` · `GET /public/achievements` · `GET /public/medpart/packages` |
| 3 | `/storage/*` | Semua form upload | `POST /storage/presign-upload` *(validasi auth/MIME/size -> pilih bucket public/private)* · `GET /storage/presign-download?key=...` *(hanya bucket private setelah cek otorisasi)* |
| 4 | `/cabinets/*` | `ADM-01..06`, `ORG-02..04` | `GET/POST /cabinets` · `GET/PATCH /cabinets/:id` · `GET/PUT /cabinets/:id/leadership` *(profil Ketum & Waketum)* · `GET /cabinets/:id/archive-readiness` · `POST /cabinets/:id/archive` · `CRUD /cabinets/:id/fields` · `CRUD /cabinets/:id/compartments` · `CRUD /cabinets/:id/master-positions` · `GET/PUT /cabinets/:id/services` *(7 layanan & `lpj_reviewer_scope`)* |
| 5 | `/assignments/*` | `ADM-05 Tab 3`, `WRK-01` (Kakom Staff), `PER-06`, `ADM-09` | `GET /assignments` · `POST /assignments/leadership` *(Admin: BPH/Kabid/Kakom)* · `POST /assignments/staff` *(Kakom: Staff Kompartemen)* · `POST /assignments/:id/end` *(Cabut penugasan -> `ended`)* |
| 6 | `/admin/system-admins` & `/admin/audit` | `ADM-10`, `ADM-12` | `GET/POST/DELETE /admin/system-admins` *(toggle `is_system_admin`, anti-self-revoke)* · `GET /admin/audit` *(filter + export CSV)* |
| 7 | `/cadres/*` | `ADM-08..09`, `DIR-01..03` *(1 API untuk Admin & PSDM!)* | `GET/POST/PATCH/DELETE /cadres` *(koreksi NIM hanya Admin)* · `GET /cadres/:id/track-record` *(7-tab)* · `GET/POST /cadres/registry` *(input/impor NIM DPO)* · `POST /cadres/:id/verify` *("Jadikan Akun Kader" + e-KTA)* |
| 8 | `/projects/*` | `WRK-03..10` *(Project 360 + semua subpage)* | `GET/POST /projects` *(buat khusus Kakom)* · `GET/PATCH /projects/:id` *(validasi wajib logo)* · `POST/DELETE /projects/:id/managers` *(khusus Kakom)* · `CRUD /projects/:id/roster` · `POST /projects/:id/progress` · `CRUD /projects/:id/tasks` · `GET /projects/:id/closure-readiness` · `POST /projects/:id/archive` *(khusus Kakom, 3 hard blocker)* |
| 9 | `/pleno` & `/calendar` | `WRK-09`, `CAL-01..04` | `CRUD /pleno-notes` · `GET/POST/PATCH/DELETE /calendar` *(filter unit/proker/hari ini 00.01 WIB + soft conflict info)* |
| 10 | `/events/*` & `/ticketing/*` | `EVT-01..09`, `ATT-01..04`, `TKT-01..08`, `PER-08..09` | `CRUD /events` · `CRUD /events/:id/ticket-types` · `POST /ticketing/reservations` *(RPC atomik lock kuota 180s)* · `POST /ticketing/reservations/:id/payment-proof` · `POST /events/:id/payments/:resId/verify` *(Panitia, bukan Bendum)* · `POST /ticketing/lookup/request-otp` & `verify-otp` · `POST /events/:id/check-in` *(QR/manual)* · `POST /events/:id/tickets/:tktId/resend` |
| 11 | `/correspondence/*` | `COR-01..07`, `WRK-05 Tab Surat` | `GET/POST/PATCH /correspondence` *(filter `?project_id=...&destination_scope=internal\|external&status=...`, langsung mengisi tabel daftar surat masuk Sekum)* · `POST/PATCH/DELETE /correspondence/:id/checklist` *(tambah/hapus/centang kebutuhan isi surat)* · `POST /correspondence/:id/review` *(Sekum: approve / complete / revision_needed / rejected)* · `PATCH /correspondence/:id/ditmawa` · `POST /correspondence/:id/reopen` *(tanpa endpoint nomor surat)* |
| 12 | `/finance/*` | `FIN-01..10`, `WRK-05 Tab Keuangan` | `GET/POST/PATCH /fund-requests` · `POST /fund-requests/:id/review` *(Bendum)* · `POST /fund-requests/:id/tranches/:n/disburse` *(Bendum + wajib bukti + auto-post kas)* · `POST /fund-requests/:id/tranches/:n/confirm` *(Unit -> `fully_disbursed`)* · `POST /fund-requests/:id/settle` *(Bendum -> `settled`)* · `GET/POST /finance/transactions` *(termasuk ajukan Setoran Internal oleh Unit berstatus `pending_confirmation`)* · `POST /finance/transactions/:id/confirm` *(Bendum konfirmasi/tolak Setoran Internal -> `posted`)* · `GET /finance/revenue-summary` *(agregat per event/medpart tanpa PII + status rekonsiliasi setoran)* · `GET /finance/reports` |
| 13 | `/documents/*` & `/lpj/*` | `DOC-01..06`, `WRK-05 Tab LPJ` | `GET/POST/PATCH /documents` · `POST /documents/:id/versions` · `GET/POST/PATCH /lpj` *(auto-sync Bab 4 presensi & Bab 5 RAB)* · `POST /lpj/:id/submit` · `POST /lpj/:id/review` *(sesuai `lpj_reviewer_scope`, tolak Bendum)* |
| 14 | `/businesses/*` & `/companies/*` | `PER-10..11`, `DIR-04..08` | `GET/POST/PATCH /businesses` · `POST /businesses/:id/submit-review` · `POST /businesses/:id/curate` *(review & publikasi terpisah)* · `CRUD /companies` *(auto-mask `pic_private_*`)* · `POST /companies/:id/histories` |
| 15 | `/cms/*`, `/medpart/*` & `/feedback/*` | `CMS-01..13`, `PUB-15..17`, `PUB-22` | `GET/PUT /cms/settings/:key` · `CRUD /cms/media` · `CRUD /cms/articles` · `CRUD /cms/achievements` · `CRUD /medpart/packages` · `POST /medpart/submissions` *(publik)* · `GET /medpart/track/:code` *(publik)* · `POST /medpart/submissions/:id/review` & `/publish` · `POST /feedback` *(publik)* · `GET/PATCH /feedback/:id` *(privat)* |
| 16 | `/shared/*` | `ORG-01`, `ORG-05..06`, `SYS-01..06` | `GET /shared/dashboard` · `GET /shared/action-center` *(1 endpoint untuk Action Center & `/approvals`!)* · `GET /shared/notifications` & `PATCH /read` · `GET /shared/activity` · `GET /shared/search` · `GET /shared/reports` |

---

## Ringkasan Keamanan Supabase (Auth + Session + RLS) & Aturan Invarian Produksi
1. **Autentikasi & Session:** Sepenuhnya dikelola oleh **Supabase Auth** (`@supabase/ssr` HTTP-only cookies di Next.js App Router Middleware). Tidak ada pengelolaan hash password manual.
2. **Defense-in-Depth (2 Lapis Otorisasi & Segregation of Duties):**
   - **Lapis 1 (API Route Handlers):** Memvalidasi session Supabase -> menjalankan `resolveServerPermissions()` berdasarkan `profiles.is_system_admin`, `cabinet_assignments` aktif, `project_managers` aktif, `cabinet_service_assignments`, dan `cabinet_policies.lpj_reviewer_scope`.
   - **Lapis 2 (PostgreSQL Row-Level Security / RLS):** Aktif di seluruh tabel dengan helper SQL function (`is_system_admin()`, `owns_special_service(key)`, `is_active_role(role)`).
   - **Batas Ketat Admin Sistem & Anti-Self-Approval:** `is_system_admin` **tidak** mendapat akses mutasi operasional (approve surat Sekum, cairkan dana Bendum, approve LPJ, tunjuk Manager Proker) dan **tidak** mem-bypass privasi Kotak Suara (`feedback_submissions`) atau kontak PIC privat (`company_partners.pic_private_*`). Multi-penugasan diperbolehkan *(mis. Staff + Pengelola Proker)*, tetapi `bendum` dan `sekum` saling eksklusif pada kabinet yang sama, dan **self-approval** (menyetujui surat/RAB/LPJ yang diajukan sendiri) ditolak di level API/RPC.
3. **Aturan Invarian & Call Arsitektur (Hasil Builder Check):**
   - **Maksimal 1 Kabinet Aktif *(call arsitektur)*:** Ditegakkan lewat partial unique index `UNIQUE(status) WHERE status = 'active'` pada `cabinets`. Saat arsip kabinet, seluruh `cabinet_assignments` aktif berubah menjadi `ended`, sedangkan item Grup F terbuka *(mis. Kotak Suara/Medpart)* tetap dapat diakses oleh Kompartemen pemilik layanan di kabinet aktif berikutnya (RLS mengecek kepemilikan `service_key` aktif).
   - **Siklus Ticketing & Kuota Atomik:**
     - *Event Gratis:* `reserve_event_ticket` langsung menerbitkan `issued_tickets` (`payment_status = 'not_required'`, `registration_status = 'issued'`) tanpa menunggu verifikasi panitia.
     - *Event Berbayar:* Reservasi mengunci kuota 180 detik; saat bukti diunggah (`pending_verification`), timer auto-expire berhenti. Jika Panitia menolak bukti bayar, status menjadi `payment_status = 'rejected'`, `registration_status = 'cancelled'`, `quota_reserved` dilepas, dan peserta mendaftar ulang.
     - *1 Tiket Aktif per NIM per Event *(call arsitektur)*:* Ditegakkan via partial unique index pada `ticket_reservations(event_id, lower(participant_nim)) WHERE registration_status NOT IN ('expired','cancelled','rejected')`.
   - **E-Sertifikat & Penutupan Proker *(call arsitektur)*:**
     - Persuratan **tidak** menyimpan atau men-generate nomor surat di database; syarat surat tuntas saat penutupan proker adalah status `approved` / `completed` / `rejected`.
     - Tambahan kolom `events.has_certificate (bool default true)`: `certificate_number` diterbitkan saat `is_checked_in = true`, dan di-reset (`null`) bila petugas membatalkan check-in.
     - Proker `cancelled` dapat langsung diarsipkan oleh Kakom tanpa LPJ 7-bab; surat/RAB berstatus `draft` yang belum pernah disubmit otomatis dibatalkan saat proker diarsipkan (tidak menjadi blocker).
     - Jika verifikasi NIM kader ditolak (`rejected`), NIM pada akun mahasiswa tidak otomatis dihapus agar riwayat tiket tetap utuh; sengketa klaim NIM diselesaikan melalui koreksi NIM oleh Admin Sistem (`ADM-09`) *(terkonfirmasi user)*.
4. **Transaksi Atomik (Database RPC / Functions):** Operasi rawan race-condition wajib dijalankan via **PostgreSQL Function (`RPC`)**:
   - Reservasi kuota tiket 180 detik (`reserve_event_ticket`) + pelepasan kuota kedaluwarsa (`expire_stale_reservations`).
   - Pencairan termin Bendum + posting otomatis `finance_transactions` dalam 1 transaksi atomik.
   - Penutupan & arsip Proker (validasi 3 hard blocker atomik) dan Arsip Kabinet (akhiri seluruh `cabinet_assignments` aktif).
5. **Keputusan Operasional Terkonfirmasi User:**
   - **Email Transaksional & 2FA:** Pengiriman **OTP Cek Tiket via NIM** dan **Email E-Tiket** menggunakan **Brevo** (ke email terdaftar, ditampilkan termasking di UI cek tiket); **2FA Personal** menggunakan **Supabase Auth Native MFA (TOTP)**.
   - **Registrasi Email Bebas:** Pendaftaran akun (`/daftar`) menerima **email aktif apa saja** (Gmail, kampus, dll.) selama email & NIM unik serta lolos verifikasi email Supabase Auth.
   - **Setoran Internal 2 Langkah:** Unit/Panitia mengajukan Setoran Internal + bukti transfer (terhubung opsional ke event/medpart, status `pending_confirmation`), lalu **Bendum mengonfirmasi terima** (`POST /api/v1/finance/transactions/:id/confirm`) agar resmi masuk saldo Buku Kas (`posted`).

---

# BAGIAN 5 — PANDUAN LENGKAP ENVIRONMENT VARIABLES (`.env.local`) & CARA MENGAMBILNYA

Semua nilai berikut disimpan pada file `.env.local` di root project (file `.env.local` **tidak boleh** di-commit ke Git).

```env
# ==========================================
# 1. SUPABASE (Database + Auth + Session)
# ==========================================
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...

# ==========================================
# 2. CLOUDFLARE R2 (2 Bucket Storage)
# ==========================================
R2_ACCOUNT_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
R2_ACCESS_KEY_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
R2_SECRET_ACCESS_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
R2_PUBLIC_BUCKET=hipmi-public-media
R2_PRIVATE_BUCKET=hipmi-private-vault
NEXT_PUBLIC_R2_PUBLIC_URL=https://pub-xxxxxxxxxxxx.r2.dev

# ==========================================
# 3. BREVO (Email OTP Cek Tiket & E-Tiket)
# ==========================================
BREVO_API_KEY=xkeysib-xxxxxxxxxxxxxxxxxxxx
BREVO_SENDER_EMAIL=noreply@domainkamu.com
BREVO_SENDER_NAME="HIPMI PT Telkom University"

# ==========================================
# 4. APP URL
# ==========================================
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Langkah 1 — Mengambil Kredensial Supabase
1. Login ke [supabase.com/dashboard](https://supabase.com/dashboard) lalu pilih (atau buat) project **HIPMI CENTRAL**.
2. Buka menu **Project Settings** (ikon gerigi di kiri bawah) -> pilih **API** (atau **Data API** & **API Keys**):
   - Salin **Project URL** -> isi ke `NEXT_PUBLIC_SUPABASE_URL`.
   - Salin **Publishable / `anon` public key** -> isi ke `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - Salin **Secret / `service_role` key** -> isi ke `SUPABASE_SERVICE_ROLE_KEY` *(khusus server-side, jangan pernah diawali `NEXT_PUBLIC_`)*.
3. Untuk autentikasi email bawaan Supabase (verifikasi email & reset password):
   - Buka **Authentication -> URL Configuration** -> set **Site URL** ke `http://localhost:3000` (saat dev) dan tambahkan Redirect URL `http://localhost:3000/auth/callback`.
   - *(Opsional tapi disarankan untuk produksi)*: Di **Project Settings -> Authentication -> SMTP Settings**, kamu juga bisa menghubungkan **Brevo SMTP** agar email verifikasi akun & reset password Supabase tidak terkena limit 2 email/jam bawaan Supabase.

### Langkah 2 — Membuat 2 Bucket & Mengambil Kredensial Cloudflare R2
1. Login ke [dash.cloudflare.com](https://dash.cloudflare.com) -> pilih menu **R2 Object Storage** di sidebar kiri.
2. **Salin Account ID:** Lihat sisi kanan dashboard R2 (atau di URL dashboard Cloudflare setelah `dash.cloudflare.com/`) -> isi ke `R2_ACCOUNT_ID`.
3. **Buat 2 Bucket:**
   - Klik **Create bucket** -> beri nama `hipmi-public-media` (lokasi: **APAC / Automatic**) -> Create.
   - Klik **Create bucket** lagi -> beri nama `hipmi-private-vault` (lokasi: **APAC / Automatic**) -> Create.
4. **Aktifkan Akses Publik HANYA pada `hipmi-public-media`:**
   - Masuk ke bucket `hipmi-public-media` -> tab **Settings** -> bagian **Public Access**:
     - Pilih **Connect Domain** (jika sudah punya domain, mis. `media.hipmitelkom.org`) **ATAU** klik **Allow Access** pada **R2.dev subdomain** (untuk dev/staging).
     - Salin URL publiknya -> isi ke `NEXT_PUBLIC_R2_PUBLIC_URL` (tanpa garis miring `/` di akhir).
   - **PENTING:** Biarkan bucket `hipmi-private-vault` tetap **Public Access: Disabled**!
5. **Atur CORS Policy pada KEDUA Bucket** (agar browser bisa upload langsung lewat Presigned PUT URL):
   - Di tab **Settings -> CORS Policy** pada `hipmi-public-media` dan `hipmi-private-vault`, tambahkan aturan:
     ```json
     [
       {
         "AllowedOrigins": ["http://localhost:3000"],
         "AllowedMethods": ["GET", "PUT", "HEAD"],
         "AllowedHeaders": ["*"],
         "ExposeHeaders": ["ETag"],
         "MaxAgeSeconds": 3600
       }
     ]
     ```
     *(Saat deploy ke produksi, tambahkan domain produksi ke `AllowedOrigins`.)*
6. **Buat API Token R2:**
   - Kembali ke halaman utama **R2 Object Storage** -> klik **Manage R2 API Tokens** -> **Create API Token**.
   - Nama token: `hipmi-central-backend`.
   - Permissions: **Object Read & Write**.
   - Specify bucket(s): pilih `hipmi-public-media` dan `hipmi-private-vault`.
   - Klik **Create API Token** -> segera salin **Access Key ID** (`R2_ACCESS_KEY_ID`) dan **Secret Access Key** (`R2_SECRET_ACCESS_KEY`) karena hanya ditampilkan sekali.

### Langkah 3 — Mengambil API Key & Sender Brevo
1. Login ke [app.brevo.com](https://app.brevo.com).
2. **Verifikasi Pengirim (Sender):**
   - Klik nama profil/organisasi di kanan atas -> **Senders, Domains & Dedicated IPs** -> tab **Senders**.
   - Tambahkan email pengirim (bisa email Gmail/organisasi untuk tahap awal, atau domain resmi yang diverifikasi DNS untuk produksi) -> verifikasi lewat link yang masuk ke inbox email tersebut.
   - Isi email terverifikasi tersebut ke `BREVO_SENDER_EMAIL`.
3. **Buat API Key:**
   - Klik nama profil di kanan atas -> **SMTP & API** -> tab **API Keys** -> klik **Generate a new API key**.
   - Beri nama `hipmi-central-api` -> salin kuncinya (`xkeysib-...`) -> isi ke `BREVO_API_KEY`.
4. *(Opsional untuk Supabase Auth SMTP)*: Di halaman **SMTP & API** -> tab **SMTP**, kamu juga bisa menyalin `Server`, `Port (587)`, `Login`, dan `SMTP Key` untuk ditempel ke menu **Custom SMTP** Supabase Dashboard.

