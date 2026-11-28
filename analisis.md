# Analisis Fitur, Alur Sistem & Pemetaan Master Jabatan — HIPMI CENTRAL

> [!IMPORTANT]
> Dokumen ini merupakan tahap **Definisi & Validasi Awal (`superpowers:brainstorming`)** sebelum merancang arsitektur Backend & skema Database. Seluruh isi diekstrak dari codebase frontend saat ini (`domain.ts`, `permission-resolver.ts`, `service-catalog.ts`, `unified-nav.ts`, `seed.ts`, dan 146 screen ID) untuk kita tinjau dan perbaiki bersama jika ada aturan yang belum tepat.

---

## 1. Pondasi Arsitektur Akses (1 Akun, Multi-Penugasan)

HIPMI CENTRAL adalah **satu aplikasi dengan 4 Area** dan **1 akun per pengguna**, yang memisahkan 4 dimensi secara tegas:

| Dimensi | Makna | Contoh Nilai |
|---|---|---|
| **Akun & Status Akun** | Identitas login & validitas akun | `active`, `verification_pending`, `inactive`, `suspended` |
| **Status Keanggotaan** | Apakah mahasiswa biasa atau kader resmi HIPMI | `not_verified` (Mahasiswa), `candidate`, `pending_verification`, `verified` (Kader), `rejected` |
| **Jabatan Struktural (Master Jabatan)** | Posisi resmi dalam 1 periode Kabinet | `ketum`, `waketum`, `sekjen`, `sekum`, `bendum`, `kabid`, `kakom`, `staff` |
| **Penugasan Operasional & Khusus** | Tugas proyek / layanan yang melekat pada periode/unit | `Pengelola Proker` (Manager), `Anggota Roster` (Member), `Pemilik Paket Layanan Khusus` (via Kompartemen), `Admin Sistem` |

### Prinsip Pemisahan Wewenang (Segregation of Duties)
1. **Admin Sistem != Pengurus Organisasi**: Admin mengelola kabinet, struktur, pengguna, dan distribusi layanan; **tidak** menyetujui surat Sekum, **tidak** mencairkan dana Bendum, dan **tidak** menunjuk Project Manager (itu hak Kakom).
2. **Jabatan Struktural != Admin Sistem**: Ketum/BPH/Kabid/Kakom tidak otomatis mendapat akses Panel Admin, kecuali secara eksplisit diberi otoritas `system_admin`.
3. **Kader != Pengurus Organisasi**: Kader terverifikasi tanpa jabatan struktural & tanpa status Pengelola Proker **hanya** mengakses Public Website & Personal Area (dengan fitur Kader tambahan), **bukan** Organization Management.
4. **Anggota Roster != Pengelola Proker**: Mahasiswa/Kader yang hanya tercatat di roster kepanitiaan proker (`access_level: Member`) hanya melihat riwayat keterlibatannya di Personal Area, **tidak** masuk ke Organization/Workspace Proker.

---

## 2. Inventaris Lengkap Fitur Sistem

### A. Fitur Publik (Tanpa Login — Semua Pengunjung)
1. **Etalase Profil & Organisasi (`PUB-01` s/d `PUB-10`)**:
   - Beranda (Hero, Pimpinan Kabinet, Benefit Kader, Kabinet Aktif, Struktur, Proker Terpublikasi, Bisnis Kader, Prestasi Terbaru, Agenda Mendatang, Berita Terbaru).
   - Tentang Kami (Sejarah, Visi-Misi, Tujuan, Nilai).
   - Direktori Kabinet (Aktif & Arsip), Detail Kabinet + Org Chart / Mindmap Struktur.
   - Direktori Bidang, Kompartemen, dan Program Kerja Terpublikasi (mendukung flag `hide_main_event_date_public` -> tampil *"Coming Soon"*).
2. **Agenda & Ticketing Publik (`PUB-11..12`, `TKT-01..08`)**:
   - Lihat daftar & detail agenda publik (Gratis / Berbayar).
   - Pilih jenis tiket, isi 6 field identitas peserta (tanpa wajib login), reservasi kuota berbatas waktu (180 detik), pembayaran QRIS + unggah bukti bayar, cek status pendaftaran.
   - **Cek Tiket via NIM + OTP** -> lihat daftar e-tiket & QR/Barcode check-in, unduh/cetak tiket.
3. **Berita & Karya Kader (`PUB-13..14`, `PUB-18..21`)**:
   - Portal Berita & Artikel Organisasi.
   - Direktori Bisnis Kader (profil usaha, produk/jasa, kontak publik, media sosial).
   - Direktori Prestasi Kader (mendukung prestasi individu maupun tim/multi-kader).
4. **Media Partner Publik (`PUB-15..17`)**:
   - Lihat informasi & paket Media Partner (Gratis / Berbayar).
   - Ajukan Media Partner **tanpa login** -> dapat **Kode Tracking Unik** (`MP-XXXX`).
   - Cek status pengajuan Media Partner via Kode Tracking.
5. **Kotak Suara Publik (`PUB-22`)**:
   - Kirim aspirasi, kritik, saran, atau pertanyaan (bisa anonim / opsional nama & kontak) -> dapat **Kode Resi Privat**.

---

### B. Fitur Autentikasi & Akun (`AUTH-01` s/d `AUTH-06`)
- Registrasi akun Mahasiswa (NIM, nama, email, no. HP, fakultas & prodi dependen, password) -> default `base_role: mahasiswa`, `cadre_status: not_verified`.
- Verifikasi email, Login, Lupa Password, Reset Password.
- Halaman Status Akun (khusus akun `verification_pending`, `inactive`, atau `suspended` agar tidak bisa masuk dashboard).

---

### C. Fitur Personal Area — Mahasiswa Umum (Non-Kader)
Menu Topbar: `Dashboard`, `Aktivitas Saya` (+ akses Profil, Keamanan, Notifikasi).

| Fitur | Cakupan |
|---|---|
| **Dashboard Personal (`PER-01`)** | Ringkasan tiket aktif, jumlah agenda publik terbuka, riwayat hadir & sertifikat, notifikasi belum dibaca, rekomendasi agenda publik & eksplorasi bisnis kader, serta info jalur menjadi Kader (DPO). |
| **Profil & Keamanan (`PER-02..04`)** | Lihat & edit profil (**NIM terkunci**, hanya Admin Sistem yang bisa koreksi), ubah password. |
| **Aktivitas Saya (`PER-07..09`)** | Daftar tiket kegiatan & registrasi saya (buka QR e-tiket), riwayat kehadiran sah (check-in), serta catatan keterlibatan proker jika pernah masuk roster panitia. |
| **Notifikasi Personal (`PER-12`)** | Inbox notifikasi terkait tiket, pembayaran, dan akun. |
| **Batasan** | Tidak bisa membuka menu **Keanggotaan**, tidak punya e-KTA, tidak bisa mendaftarkan Bisnis Kader, tidak bisa masuk Organization/Workspace/Admin. |

---

### D. Fitur Personal Area — Kader Tanpa Jabatan Organisasi (Kader Biasa / Non-Pengurus)
Menu Topbar: `Dashboard`, `Aktivitas Saya`, **`Keanggotaan`**.
Mendapat **seluruh fitur Mahasiswa Umum**, ditambah:

| Fitur Tambahan Khusus Kader | Cakupan |
|---|---|
| **Informasi Internal Kader & Jenjang (`PER-01`, `PER-05`)** | Pengumuman internal kader, status jenjang **Kader Tingkat 1 / 2 / 3** (DPO -> LKK -> Strategis), dan timeline tahapan kaderisasi. |
| **e-KTA Digital (`PER-05`)** | Kartu Tanda Anggota resmi dengan Nomor Induk Anggota, QR code verifikasi, dan fitur perbesar/cetak e-KTA. |
| **Riwayat Jabatan & Kepanitiaan (`PER-06`)** | Histori jabatan struktural lintas kabinet (tetap tersimpan meski sudah demisioner/kabinet diarsipkan) serta riwayat amanah kepanitiaan proker dari roster. |
| **Bisnis Saya (`PER-10..11`)** | Tambah, edit, simpan draf, dan **ajukan kurasi** usaha/startup milik sendiri agar ditinjau Kompartemen pengelola Bisnis Kader sebelum tayang ke direktori publik. |
| **Batasan** | Tetap **tidak** memiliki akses ke Organization Management / Workspace, kecuali jika ditunjuk sebagai **Pengelola Proker** oleh Kakom atau diangkat ke jabatan struktural oleh Admin. |

---

### E. Fitur Umum Organisasi & Workspace (Internal Pengurus & Pengelola Proker)
Digunakan oleh pengurus struktural (`Ketum`, `Waketum`, `Sekjen`, `Sekum`, `Bendum`, `Kabid`, `Kakom`, `Staff`) dan `Pengelola Proker` sesuai ruang lingkup masing-masing:

1. **Dashboard Organisasi & Action Center (`ORG-01..06`, `SYS-01..06`)**:
   - Dashboard dinamis sesuai role, Struktur Kabinet, Monitoring Bidang (`ORG-03`), Monitoring Kompartemen (`ORG-04`), Action Center / Approval Center lintas modul (`ORG-05`, `SYS-04`), Statistik & Laporan Organisasi (`ORG-06`, `SYS-01..02`), Notifikasi, Activity History, dan Global Search (terfilter scope).
2. **Workspace Bertingkat (`WRK-01..10`)**:
   - **Workspace Bidang** (Pemantauan oleh Kabid & Top Management atas seluruh Kompartemen & Proker di bawahnya).
   - **Workspace Kompartemen** (Dikelola Kakom & Staff unit: **menunjuk & mencabut Staff Kompartemen via NIM oleh Kakom**, daftar Proker, buat Proker baru, Pleno & Notulensi rapat unit, kalender unit).
   - **Workspace Project 360 (`WRK-05..10`)**:
     - Ringkasan & Progres Naratif (tahapan, capaian, kendala, rencana — **tanpa angka persentase**).
     - Tim & Roster Panitia (CRUD anggota panitia, dukung kader maupun non-kader via lookup NIM).
     - Penunjukan & Pencabutan **Pengelola Proker (Manager)** khusus oleh **Kakom** (wajib kader terverifikasi).
     - Task Board Bersama 4 Kolom (`To Do`, `In Progress`, `Blocked`, `Done`).
     - Tab terintegrasi: Agenda/Event, Persuratan Proker, Keuangan Proker, Dokumen & LPJ, Riwayat & Audit Proker.
     - Penutupan & Arsip Proker (khusus Kakom, dengan validasi syarat wajib).
3. **Kalender Organisasi Satu Pintu (`CAL-01..04`)**:
   - Jadwal Rapat, Pleno, Event Formal, Main Event Proker, Lainnya (visibilitas Internal / Publik).
   - **Soft Conflict Detection** (peringatan jika ada jadwal di tanggal sama, tetapi tidak memblokir pembuatan).
   - Jadwal hari ini otomatis menjadi pengumuman dashboard mulai pukul **00.01 WIB**.
4. **Persuratan Terpusat (`COR-01..07`)**:
   - Pengajuan surat (jalur **Surat Umum** atau **Untuk Ditmawa**).
   - Review & Checklist 4 butir kelengkapan oleh **Sekum** (Setujui / Minta Revisi / Reopen dengan alasan wajib).
   - Penomoran surat otomatis terkunci (`XXX/HIPMI-TELKOM/UNIT/ROMAN/YEAR`) oleh **Sekum**.
   - Monitoring & update status disposisi **Ditmawa** (`COR-06`) serta Arsip Persuratan (`COR-07`).
5. **Manajemen Keuangan (`FIN-01..10`)**:
   - Pengajuan Dana / RAB langsung ke **Bendum** (rincian pos biaya + tautan proposal RAB).
   - Review, penyesuaian nominal disetujui, persetujuan / penolakan oleh **Bendum**.
   - Pencairan bertahap per **Termin (Disbursement)** dengan bukti transfer oleh Bendum (otomatis mencatat kas keluar di Buku Kas) + **Konfirmasi Penerimaan Dana** oleh unit/panitia pelaksana.
   - Buku Kas & Input Transaksi Organisasi, Buku Kas Internal Unit/Proker, Monitoring Agregat Pendapatan (Tiket + Medpart), dan Laporan Arus Kas/Neraca.
6. **Manajemen Event, Tiket & Presensi (`EVT-01..09`, `ATT-01..04`)**:
   - Buat & kelola event (terhubung atau tidak terhubung ke Proker), atur jenis tiket, harga, kuota, dan jadwal penjualan.
   - Database peserta, **Verifikasi Bukti Pembayaran Tiket** (oleh Panitia/Organizer, **bukan Bendum**), penerbitan & pengiriman e-tiket.
   - **Presensi Check-in**: Scanner QR/Barcode + Check-in Manual + Rekap Daftar Hadir & Laporan Event.
7. **Document Center & LPJ 7-Bab (`DOC-01..06`)**:
   - Repositori dokumen organisasi berversi (Proposal, Surat, LPJ, Dokumentasi, Lainnya) & Arsip historis.
   - **LPJ 7 Bagian Terintegrasi** (Identitas, Ringkasan, Pelaksanaan, Peserta & Kehadiran *auto-sync presensi*, Ringkasan Keuangan *auto-sync RAB/kas*, Dokumentasi, Evaluasi).
   - Review & pengesahan LPJ oleh pihak yang ditetapkan Admin (`Top Management`, `Sekum`, atau `Keduanya` — **Bendum selalu Read-Only**).
8. **Referensi Sponsor & Mitra (Read-Only Terbuka)**:
   - Seluruh pengurus organisasi & Pengelola Proker memiliki akses **baca (Read-Only)** ke direktori Sponsor & Mitra sebagai referensi kerja sama.

---

### F. Fitur Khusus yang HANYA Diberikan / Didistribusikan oleh Admin

Di HIPMI CENTRAL, ada **3 kelompok fitur khusus** yang otoritasnya **tidak melekat permanen pada 1 jabatan baku**, melainkan **diberikan/diatur oleh Admin Sistem** per periode kabinet:

#### 1. 7 Paket Layanan Khusus All-in-One (`ADM-11` / `service-catalog.ts`)
Admin menetapkan **1 Kompartemen Pengelola** untuk masing-masing paket (berlaku *All-in-One* penuh untuk Kakom & Staff kompartemen tersebut, dan menunya otomatis muncul di Topbar mereka):

| # | Key Paket | Nama Layanan Khusus | Hak Kelola Penuh (Kompartemen Pemilik) | Hak Pantau (Read-Only) |
|---|---|---|---|---|
| 1 | `cadres` | **Database Kader & Rekam Jejak** (`DIR-01..03`) | CRUD data kader, verifikasi NIM & kelulusan diklat, terbitkan nomor e-KTA, lihat rekam jejak 7-tab kader. | Pimpinan Kabinet, Sekum, Kabid induk *(+ Admin Sistem juga bisa kelola)* |
| 2 | `achievements` | **Kader Berprestasi** (`CMS-06..07`) | Catat, edit, hapus prestasi, tautkan ke 1 atau banyak kader (tim), verifikasi & publish ke portal Karya Kader. | Pimpinan Kabinet, Kabid induk |
| 3 | `medpart` | **Media Partner (Gratis & Berbayar)** (`CMS-08..11`) | Konfigurasi paket Medpart (harga, benefit, QRIS), review pengajuan eksternal, verifikasi bukti bayar, publikasi manual materi. | Pimpinan Kabinet, Bendum (rekap pendapatan), Kabid induk |
| 4 | `articles` | **Berita & Artikel Organisasi** (`CMS-04..05`) | Tulis, edit, hapus berita/artikel, kelola kategori & cover, publish/unpublish ke portal publik. | Pimpinan Kabinet, Sekum, Kabid induk |
| 5 | `feedback` | **Kotak Suara (Aspirasi Privat)** (`CMS-12..13`) | Baca aspirasi privat, triage, disposisi/routing ke unit terkait, catat tindak lanjut internal & tutup tiket. | Pimpinan Kabinet, Sekum |
| 6 | `businesses` | **Kurasi Bisnis Kader** (`DIR-04..05`) | Review pengajuan usaha dari kader, minta revisi/tolak/setujui kelayakan, publish/unpublish ke etalase Bisnis Kader. | Pimpinan Kabinet, Kabid induk |
| 7 | `companies` | **Database Perusahaan, Sponsor & Mitra** (`DIR-06..08`) | Tambah, edit, hapus data perusahaan/sponsor/vendor, kelola kontak PIC privat & histori kerja sama lintas proker. | **Terbuka Read-Only** bagi seluruh pengurus & Pengelola Proker |

> [!NOTE]
> Di frontend juga terdapat **CMS Homepage (`CMS-02`)** dan **Media Library (`CMS-03`)** yang ikut bersama unit pengelola konten/publikasi (`articles`/`medpart`), serta **Kebijakan Reviewer LPJ** yang diatur Admin di halaman yang sama (`ADM-11`): memilih apakah pengesah LPJ adalah `top_management`, `sekum`, atau `both`.

#### 2. Fitur Eksklusif Panel Admin Sistem (`ADM-01` s/d `ADM-12`)
Hanya bisa diakses oleh akun berotoritas `system_admin` (yang penunjukan & pencabutannya juga hanya dilakukan oleh Admin Sistem di `ADM-10`):
- **Cabinet Center (`ADM-01..03`)**: Membuat, mengedit, mengaktifkan periode Kabinet baru.
- **Arsip & Penutupan Kabinet (`ADM-04`)**: Validasi checklist tanggungan (Proker belum tutup, LPJ belum sah, surat terbuka, dana belum tuntas) dan mengunci kabinet menjadi Arsip Read-Only (atau reaktivasi).
- **Struktur, Master Jabatan & Penempatan Pimpinan (`ADM-05..07`)**: CRUD Bidang & Kompartemen, kelola Master Jabatan, menempatkan kader terverifikasi ke jabatan **BPH, Kabid, dan Kakom** via pencarian NIM *(sedangkan penunjukan Staff Kompartemen dilakukan oleh masing-masing Kakom di Workspace Kompartemen)*.
- **Manajemen Pengguna & Koreksi NIM (`ADM-08..09`)**: Kelola seluruh akun pengguna, aktivasi/suspend akun, **koreksi NIM terkunci**, verifikasi kader & e-KTA, lihat rekam jejak 7-tab.
- **Distribusi 7 Layanan Khusus & Kebijakan Reviewer LPJ (`ADM-11`)**.
- **Hak Akses Admin Sistem (`ADM-10`)**: Grant & Revoke otoritas `system_admin` (dengan proteksi anti-self-revoke).
- **System Audit Log (`ADM-12`)**: Log audit permanen (Read-Only) seluruh perubahan kritis sistem.

---

## 3. Penjabaran Alur (End-to-End Business Flows)

### A. Alur Fitur Umum

```mermaid
flowchart LR
  subgraph Onboarding["1. Registrasi -> Kader -> Pengurus"]
    R1["Daftar Akun<br/>(Mahasiswa, NIM terkunci)"] --> R2["Verifikasi Email<br/>(active)"]
    R2 --> R3["Ikuti DPO / Diklat<br/>(candidate / pending)"]
    R3 --> R4["Verifikasi Unit Kaderisasi / Admin<br/>(verified + e-KTA terbit)"]
    R4 --> R5["Penempatan Jabatan oleh Admin<br/>atau Tunjuk Manager oleh Kakom"]
  end
```

1. **Alur Registrasi & Siklus Akun**:
   - Pengguna daftar (`AUTH-02`) -> akun `verification_pending`, `base_role: mahasiswa`, `cadre_status: not_verified`.
   - Verifikasi email (`AUTH-03`) -> `account_status: active` -> masuk Personal Area Mahasiswa.
   - Jika akun `inactive` atau `suspended`, login diarahkan ke `/status-akun` (`AUTH-06`).
2. **Alur Program Kerja (Project 360 Lifecycle)**:
   - **Kakom** membuat Proker di Workspace Kompartemen (`draft` / `planned`, `publication: unpublished`).
   - **Kakom** menunjuk 1 atau lebih **Pengelola Proker (Manager)** dari daftar **Kader Terverifikasi** via lookup NIM (otomatis membuka akses Workspace Proker bagi Manager tersebut).
   - **Kakom / Manager** mengelola Roster Panitia (bisa kader/non-kader), mencatat Progres Naratif, mengelola Task Board 4 kolom, serta mengajukan Surat, Dana, Event, dan Dokumen.
   - **Aturan Wajib Logo**: Proker **tidak boleh** diubah ke status `ongoing` atau `published` sebelum `logo_url` terisi.
   - **Penutupan Proker (Khusus Kakom)**: Setelah (1) LPJ `approved`, (2) seluruh surat proker selesai, dan (3) seluruh dana proker `settled`/`rejected` -> Kakom menutup Proker menjadi `archived` (Read-Only, histori & roster tetap permanen di rekam jejak kader).
3. **Alur Persuratan (`COR`)**:
   - Unit/Proker (Kakom, Kabid, Manager Proker, Sekum, atau Staff berizin) membuat pengajuan surat (`draft` -> `submitted`), memilih jalur: **Surat Umum** atau **Untuk Ditmawa**.
   - **Sekum** memeriksa dokumen dan wajib mencentang **4 butir checklist kelengkapan**:
     - Jika kurang -> `revision_needed` + catatan revisi -> pengaju perbaiki & submit ulang.
     - Jika lengkap -> `approved`.
   - **Sekum** menerbitkan nomor surat otomatis (`COR-05`) -> status menjadi `issued` (dan masuk arsip `COR-07`).
   - Khusus jalur **Untuk Ditmawa**: **Sekum** melacak & memperbarui status disposisi kampus di `COR-06` (`not_dispatched` -> `submitted_to_ditmawa` -> `under_review_ditmawa` -> `approved_by_ditmawa` / `revision_requested` -> `completed`).
   - **Reopen**: Jika surat selesai perlu ditinjau ulang, hanya **Sekum** yang dapat melakukan `reopen` dengan **alasan wajib** (tercatat di audit).
4. **Alur Keuangan & Pencairan Dana (`FIN`)**:
   - Unit/Proker mengajukan RAB (`draft` -> `submitted`) langsung ke **Bendum** beserta rincian pos biaya dan dokumen proposal.
   - **Bendum** meninjau RAB:
     - Dapat **Menolak** (`rejected` + alasan wajib), meminta **Revisi**, atau **Menyetujui** (`approved`) dengan nominal yang bisa disesuaikan (`approved_amount`).
   - **Pencairan per Termin (`FIN-07`)**:
     - Bendum mencairkan Termin #1, #2, dst. (`pending` -> `transferred`) + bukti transfer -> **otomatis** membukukan transaksi `expense` (`posted`) ke Buku Kas Organisasi.
     - Unit/Panitia pelaksana melakukan **Konfirmasi Penerimaan Dana** (`transferred` -> `confirmed`).
     - Jika seluruh termin terkonfirmasi -> `fully_disbursed` -> setelah pertanggungjawaban kas/LPJ tuntas -> `settled`.
   - **Buku Kas & Laporan**: Bendum mencatat pemasukan/pengeluaran/transfer umum, memantau agregat pendapatan Tiket & Medpart (`FIN-09`), dan menyusun laporan fiskal (`FIN-10`).
5. **Alur Event, Public Ticketing & Presensi (`EVT`, `TKT`, `ATT`)**:
   - Pengelola Event membuat agenda (via Kalender Satu Pintu `CAL-04`), mengatur jenis tiket (`gratis` / `berbayar`), harga, kuota, dan periode jual.
   - **Event Gratis**: Peserta isi 6 field identitas -> status langsung `confirmed` -> e-tiket + QR token terbit.
   - **Event Berbayar**:
     - Peserta pilih tiket & isi data -> sistem mengunci kuota sementara (`reserved`, `quota_reserved + 1`) dengan **timer 180 detik**.
     - Jika timer habis tanpa unggah bukti -> `expired` & kuota dikembalikan.
     - Peserta bayar QRIS & unggah bukti bayar -> `pending_verification`.
     - **Panitia/Organizer** (bukan Bendum) memeriksa bukti bayar di `EVT-07`:
       - **Setujui**: `payment_status = paid`, `registration_status = confirmed`, `quota_sold + 1`, `quota_reserved - 1`, **E-Tiket + Token QR terbit** & dikirim.
       - **Tolak**: `payment_status = rejected`, `registration_status = cancelled`, kuota dikembalikan.
   - **Cek Tiket Publik**: Peserta masukkan NIM -> verifikasi OTP -> lihat & cetak e-tiket.
   - **Hari-H Presensi**: Petugas Check-in scan QR / cari manual (`ATT-02`, `ATT-04`) -> `is_checked_in = true`, tercatat timestamp & operator -> otomatis masuk ke Rekap Presensi, Personal Area peserta, dan Bab 4 LPJ.
6. **Alur LPJ 7-Bab (`DOC-04..05`)**:
   - Manager Proker / Kakom menyusun LPJ 7 bagian (Bab 4 auto-tarik data presensi event, Bab 5 auto-tarik realisasi RAB/kas).
   - Simpan `draft` -> `submitted` ke Reviewer LPJ (sesuai kebijakan Admin: Top Management / Sekum / Keduanya).
   - Reviewer meninjau: `revision_needed` (wajib catatan) atau `approved`.
   - **Bendum** hanya memantau Bab 5 / rekap keuangan (Read-Only), tidak mengesahkan LPJ.
   - LPJ `approved` menjadi prasyarat wajib Kakom menutup Proker.
7. **Alur Kalender Organisasi (`CAL`)**:
   - Pengurus membuat jadwal (Rapat / Pleno / Event Formal / Main Event Proker) dengan visibilitas Internal atau Publik.
   - Sistem mengecek tanggal yang sama dan menampilkan peringatan lunak (*Soft Conflict Warning*) tanpa memblokir.
   - Jadwal pada tanggal berjalan tampil sebagai pengumuman aktif mulai `00.01 WIB`.

---

### B. Alur 7 Fitur Khusus (Layanan yang Diberikan Admin) & Siklus Kabinet

1. **Alur Verifikasi Kader & e-KTA (`cadres`)**:
   - Mahasiswa umum mengikuti diklat -> masuk antrean `candidate` / `pending_verification` (atau ditambahkan manual oleh unit Kaderisasi/Admin).
   - Kompartemen pemilik `cadres` (atau Admin) memverifikasi kecocokan NIM & kelulusan -> status jadi `verified`, `base_role` naik dari `mahasiswa` ke `kader`, nomor e-KTA diterbitkan, menu **Keanggotaan** otomatis terbuka di Personal Area user.
2. **Alur Kurasi & Publikasi Bisnis Kader (`businesses`)**:
   - Kader terverifikasi mendaftarkan bisnis di Personal Area (`draft` -> klik *Ajukan Kurasi* -> `in_review`).
   - Kompartemen pemilik `businesses` meninjau di `DIR-05` dengan **2 aksi terpisah**:
     - (1) **Keputusan Review**: `approved` / `revision_needed` (+ catatan) / `rejected`.
     - (2) **Keputusan Publikasi**: `published` / `unpublished` / `archived` (hanya bisnis `approved` yang layak tayang di portal publik `PUB-18..19`).
3. **Alur Media Partner (`medpart`)**:
   - Kompartemen pemilik `medpart` mengatur paket Gratis & Berbayar (harga, benefit, syarat, QRIS) di `CMS-10`.
   - Pihak eksternal mengajukan lewat formulir publik (`PUB-16`, tanpa login) + unggah poster (+ bukti bayar jika berbayar) -> mendapat Kode Tracking (`MP-XXXX`).
   - Kompartemen pemilik `medpart` memeriksa pengajuan & bukti bayar di `CMS-09` (`submitted` -> `payment_verified` / `revision` / `approved` / `rejected`).
   - Eksekusi publikasi dilakukan secara manual di Meja Tayang (`CMS-11`) -> status `published` (terlihat oleh pemohon via halaman Cek Status `PUB-17`, dan nominal paket berbayar masuk rekap pendapatan Bendum `FIN-09`).
4. **Alur Berita & Artikel (`articles`) & Prestasi Kader (`achievements`)**:
   - Kompartemen pemilik membuat draf berita/prestasi (prestasi mendukung penautan multi-kader `linked_cadre_ids`).
   - Review/editing -> `published` ke portal publik `PUB-13..14` / `PUB-20..21` -> prestasi otomatis tampil di rekam jejak 7-tab kader terkait.
5. **Alur Kotak Suara Privat (`feedback`)**:
   - Publik mengirim aspirasi di `PUB-22` -> mendapat Kode Resi -> masuk ke inbox tertutup (`CMS-12`, **tidak pernah tayang publik**).
   - Kompartemen pemilik `feedback` melakukan triage di `CMS-13`: tentukan unit disposisi (`routed_to_unit`), ubah status (`submitted` -> `in_progress` -> `closed`), catat tindak lanjut internal.
6. **Alur Database Perusahaan, Sponsor & Mitra (`companies`)**:
   - Kompartemen pemilik `companies` menambah/mengedit data perusahaan, kontak PIC privat, status relasi (`Penjajakan` / `Aktif` / `Selesai`), dan catatan histori kerja sama per proker.
   - Seluruh pengurus organisasi & Pengelola Proker dapat melihat direktori sebagai referensi (Read-Only).
7. **Alur Siklus Kabinet & Arsip (`ADM-01..04`)**:
   - Admin membuat Kabinet baru -> susun Bidang & Kompartemen -> tetapkan Master Jabatan -> tempatkan pengurus via NIM -> distribusikan 7 Paket Layanan Khusus & Reviewer LPJ.
   - Di akhir periode, Admin membuka validasi arsip (`ADM-04`): sistem memeriksa 4 kesiapan (Proker, LPJ, Surat, Dana) -> konfirmasi ketik `ARSIPKAN` -> kabinet dikunci Read-Only, riwayat jabatan seluruh pengurus tetap terjaga permanen.

---

## 4. Pemetaan Kewenangan Per Master Jabatan

### A. Ringkasan Akses Area & Scope

| Master Jabatan / Peran | `base_role` | Area Diakses | Lingkup Data (Scope) | Catatan Kunci |
|---|---|---|---|---|
| **Mahasiswa Umum** | `mahasiswa` | Public, Personal (Dasar) | Data pribadi sendiri | Tidak punya menu Keanggotaan / e-KTA / Bisnis. |
| **Kader Biasa (Non-Pengurus)** | `kader` | Public, Personal (Lengkap) | Data pribadi + Keanggotaan + Bisnis sendiri | Tidak masuk Organization/Workspace. |
| **Anggota Roster Proker** | `mahasiswa` / `kader` | Public, Personal | Data pribadi + info keterlibatan proker sendiri | `RosterMember (Member)` **tidak** membuka Organization Area. |
| **Pengelola Proker Murni** | `kader` / `staff` + `ProjectManager` | Public, Personal, **Workspace Proker** | **Hanya** Proker yang ditugaskan + Sponsor (RO) | Terisolasi dari menu organisasi pusat. |
| **Staff Organisasi** | `staff` | Public, Personal, Organization, Workspace Kompartemen | Kompartemen penempatannya + **Paket Layanan Khusus** milik kompartemennya | **Ditunjuk & dicabut oleh Kakom** kompartemennya (via NIM, wajib Kader Terverifikasi). Otomatis mewarisi hak penuh Paket Layanan Khusus milik kompartemennya. |
| **Kepala Kompartemen (Kakom)** | `kakom` | Public, Personal, Organization, Workspace Kompartemen & Proker | Kompartemennya + semua Proker di bawahnya + **Paket Layanan Khusus** kompartemennya | Pemilik unit: **menunjuk/mencabut Staff Kompartemen**, membuat Proker, menunjuk/mencabut Manager Proker, & menutup Proker. |
| **Kepala Bidang (Kabid)** | `kabid` | Public, Personal, Organization, Workspace Bidang | Seluruh Kompartemen & Proker di bawah 1 Bidang (dominan Monitoring) | Dapat mengajukan surat & memantau layanan kompartemen di bawahnya. |
| **Bendahara Umum (Bendum)** | `bendum` | Public, Personal, Organization (Keuangan) | Keuangan seluruh Kabinet + Rekap Medpart (RO) + LPJ Keuangan (RO) | Otoritas tunggal persetujuan RAB, pencairan termin & buku kas. **Read-Only** pada pengesahan LPJ & verifikasi tiket peserta. |
| **Sekretaris Umum (Sekum)** | `sekum` | Public, Personal, Organization (Persuratan & Dokumen) | Persuratan & Dokumen seluruh Kabinet + Pantau Kader/Berita/Kotak Suara (RO) | Otoritas tunggal review checklist surat, penomoran otomatis, Ditmawa, & reopen surat. Dapat mengesahkan LPJ (jika diaktifkan Admin). |
| **Pimpinan Kabinet** *(Ketum, Waketum, Sekjen)* | `ketum`, `waketum`, `sekjen` | Public, Personal, Organization (Monitoring Eksekutif) | **Seluruh Kabinet** (Bidang, Kompartemen, Proker, Surat, Kas, 7 Layanan — Read-Only) | Monitoring penuh lintas modul, kelola kalender, & dapat mengesahkan LPJ (sesuai kebijakan Admin). Tidak mengambil alih tombol approve surat Sekum / cairkan dana Bendum. |
| **Admin Sistem** | `system_admin` (atau izin `system:superadmin`) | Public, Personal, **Admin Panel** *(+ Org hanya jika merangkap jabatan)* | Konfigurasi platform & seluruh Kabinet | Kelola Kabinet, Struktur, Master Jabatan, Penempatan, Koreksi NIM, 7 Layanan Khusus, Hak Admin, Audit Log. |

---

### B. Matriks Detail Aksi per Master Jabatan

Legenda: **CRUD** = Kelola Penuh · **C/R** = Buat/Ajukan & Lihat · **REV/APP** = Review & Setujui · **RO** = Pantau (Read-Only) · **OWN** = Milik Sendiri / Unit Sendiri · **SVC** = Penuh *jika* Kompartemennya ditunjuk Admin sebagai pemilik Paket Layanan Khusus tersebut · **—** = Tidak Ada Akses.

| Modul / Fitur | Mahasiswa | Kader | Manager Proker Murni | Staff Org | Kakom | Kabid | Bendum | Sekum | Top Mgmt (Ketum/Waketum/Sekjen) | Admin Sistem |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Personal Dasar** (Profil, Tiket, Hadir, Notif) | OWN | OWN | OWN | OWN | OWN | OWN | OWN | OWN | OWN | OWN |
| **Keanggotaan, e-KTA & Bisnis Saya** | — | OWN | OWN* | OWN | OWN | OWN | OWN | OWN | OWN | OWN* |
| **Workspace Bidang (Monitoring)** | — | — | — | — | — | RO (Bidang) | — | RO | RO (All) | RO |
| **Workspace Kompartemen, Pleno & Kelola Staff Unit** | — | — | — | C/R (Unit) | **CRUD (Unit + Tunjuk Staff)** | RO (Bidang) | — | RO | RO (All) | RO |
| **Buat Proker, Tunjuk Manager, Tutup Proker** | — | — | — | — | **CRUD (Unit)** | RO (Bidang) | — | RO | RO (All) | — |
| **Operasional Proker** (Info, Progres, Roster, Task) | — | — | **CRUD (Assigned)** | RO (Unit) | **CRUD (Unit)** | RO (Bidang) | — | RO | RO (All) | — |
| **Kalender Organisasi** | — | — | C/R (Proker) | C/R (Unit) | CRUD (Unit) | CRUD (Bidang) | C/R | CRUD | CRUD | RO |
| **Pengajuan Surat (Buat/Edit Draf)** | — | — | C/R (Proker) | C/R* | C/R (Unit) | C/R (Bidang) | — | C/R | RO | — |
| **Review Surat, Nomor Otomatis, Ditmawa, Reopen** | — | — | — | — | — | — | — | **REV/APP** | RO | — |
| **Pengajuan Dana / RAB & Konfirmasi Terima Termin** | — | — | C/R (Proker) | C/R* | C/R (Unit) | RO (Bidang) | C/R | — | RO | — |
| **Approve RAB, Cairkan Termin, Buku Kas & Laporan Fiskal** | — | — | — | — | — | — | **REV/APP & CRUD** | — | RO | — |
| **Kelola Event, Tiket, Verifikasi Bayar & Check-in** | — | — | **CRUD (Proker)** | C/R* | **CRUD (Unit)** | RO (Bidang) | RO (Pendapatan) | RO | RO / CRUD* | — |
| **Susun & Submit LPJ 7-Bab** | — | — | **CRUD (Proker)** | — | **CRUD (Unit)** | RO (Bidang) | RO (Bab 5) | RO | RO | — |
| **Review & Pengesahan LPJ** | — | — | — | — | — | — | **RO (Dilarang Approve)** | **REV/APP** *(kebijakan Admin)* | **REV/APP** *(kebijakan Admin)* | Atur Kebijakan |
| **Layanan Khusus 1: Database Kader & e-KTA** | — | — | — | **SVC** | **SVC** | RO (Induk) | — | RO | RO | **CRUD** |
| **Layanan Khusus 2: Kader Berprestasi** | — | — | — | **SVC** | **SVC** | RO (Induk) | — | — | RO | RO |
| **Layanan Khusus 3: Media Partner** | — | — | — | **SVC** | **SVC** | RO (Induk) | RO (Pendapatan) | — | RO | RO |
| **Layanan Khusus 4: Berita & Artikel** | — | — | — | **SVC** | **SVC** | RO (Induk) | — | RO | RO | RO |
| **Layanan Khusus 5: Kotak Suara Privat** | — | — | — | **SVC** | **SVC** | RO (Induk) | — | RO | RO | RO |
| **Layanan Khusus 6: Kurasi Bisnis Kader** | — | — | — | **SVC** | **SVC** | RO (Induk) | — | — | RO | RO |
| **Layanan Khusus 7: Database Sponsor & Mitra** | — | — | RO | **SVC / RO** | **SVC / RO** | RO | RO | RO | RO | RO |
| **Admin Panel** (Kabinet, Struktur, Master Jabatan, Penempatan, Koreksi NIM, 7 Layanan, Hak Admin, Audit) | — | — | — | — | — | — | — | — | — | **CRUD** |

*\*Keterangan tanda bintang:*
- `OWN*`: Aktif jika akun berstatus `cadre_status === "verified"`.
- `C/R*` pada Staff: di prototype lama bergantung pada `additional_permissions` individual (`correspondence:create`, `finance:create`, `event:manage`, `payment:verify`, `attendance:scan`). Perlu kita putuskan apakah tetap ada di backend atau disederhanakan.

---

## 5. Temuan Inkonsistensi Frontend yang Wajib Kita Perbaiki Sebelum Desain Backend & Database

Saat membedah codebase saat ini, ditemukan **7 ketidakkonsistenan / celah desain** yang harus diluruskan sebelum skema database dan API dirancang:

1. **Enum Status Duplikat & Campur Bahasa (`domain.ts`)**:
   - Contoh: `revision` vs `revision_needed`, `partially_disbursed` vs `disbursed_partial`, `soldout` vs `sold_out`, `FeedbackStatus` campur Indonesia (`Baru`, `Selesai`) & Inggris (`submitted`, `closed`).
   - **Usulan perbaikan**: Tetapkan **1 set enum kanonik berbahasa Inggris (snake_case)** di database & API, lalu mapping label Indonesia hanya di layer UI.
2. **Penempatan `Staff` ke Kompartemen Belum Tersimpan di Data (`ADM-05` & `permission-resolver.ts`)**:
   - Di frontend saat ini, penempatan `staff` ke kompartemen tidak disimpan saat admin menekan *Simpan Penempatan*, dan mapping user demo ke kompartemen masih di-hardcode di `permission-resolver.ts`.
   - **Usulan perbaikan**: Di database wajib ada tabel **`cabinet_assignments`** (menghubungkan `user_id`, `cabinet_id`, `master_position_id`, `field_id`, `compartment_id`, `sk_number`, `status`, `started_at`, `ended_at`) sehingga 1 user bisa punya riwayat lintas kabinet dan multi-penugasan secara nyata.
3. **Dualisme Aturan Penutupan Proker (`WRK-05` vs `WRK-10`)**:
   - Di `WRK-05` (Project 360), syarat tutup proker = LPJ `approved` + Surat selesai + Dana `settled/rejected` -> status `archived`.
   - Di `WRK-10` (`/closure`), syarat tutup proker = semua Task `Done` + LPJ `submitted/approved` -> status `completed` (tanpa lock).
   - **Perlu diputuskan**: Syarat tutup proker kanonik mana yang dipakai backend, dan apakah status akhir adalah `archived` atau `completed` -> `archived`?
4. **Dualisme Halaman Master Jabatan (`ADM-05 Tab 2` vs `ADM-07`)**:
   - `ADM-05 Tab 2` mengelola Master Jabatan Struktural (Ketum, Waketum, Sekjen, Sekum, Bendum, Kabid, Kakom, Staff, plus jabatan kustom seperti Wakil Bendum).
   - `ADM-07` (`/positions`) justru berisi tabel `RosterMember` panitia proker.
   - **Usulan perbaikan**: Di backend, pisahkan jelas antara **Master Jabatan Kabinet (`master_positions`)** milik Admin dan **Roster Kepanitiaan Proker (`project_roster`)** milik Kakom/Manager Proker.
5. **Dualisme Model Permission (Paket Kompartemen All-in-One vs Permission Granular per User)**:
   - Di `ADM-11`, 7 Layanan Khusus bersifat **All-in-One per Kompartemen** (semua Kakom + Staff di kompartemen tersebut dapat hak penuh).
   - Di `seed.ts` (28 akun demo), masih ada pemisahan granular per individu (misal `content_creator` vs `publisher`, `staff.surat`, `staff.finance`, `checkin staff` khusus scan presensi, `lpj:review` untuk staff).
   - **Perlu diputuskan**: Di backend nanti, apakah kita pakai **All-in-One per Kompartemen murni** untuk 7 Layanan Khusus, atau tetap dukung **granular override permission per user**?
6. **Status `settled` pada Pengajuan Dana (`FIN-07`) & Sinkronisasi Pendapatan Tiket/Medpart (`FIN-09`)**:
   - Di `FIN-07`, setelah semua termin dikonfirmasi, status berhenti di `fully_disbursed` — belum ada langkah resmi untuk menandai `settled` (padahal syarat tutup proker & arsip kabinet mengecek `settled`).
   - Selain itu, saat pembayaran Tiket (`EVT-07`) atau Medpart Berbayar (`CMS-09`) disetujui, apakah sistem cukup menghitungnya secara agregat di laporan `FIN-09`, atau **otomatis** membuat entri `income` di Buku Kas (`finance_transactions`)?
7. **Alur Pengajuan Menjadi Kader dari Sisi Mahasiswa**:
   - Di `DIR-03`, ada antrean kandidat `candidate` / `pending_verification`, tetapi di Personal Area Mahasiswa belum ada form pendaftaran/klaim kader (mengunggah bukti lulus DPO/Diklat) — apakah memang kader baru selalu di-input/diimpor oleh Kompartemen Kaderisasi (PSDM), atau Mahasiswa bisa mengajukan verifikasi sendiri dari Personal Area?

---

## 6. Keputusan Final Arsitektur (Acuan Desain Backend & Database)

Seluruh 7 temuan di atas dikunci dengan keputusan final berikut agar selaras 100% dengan dokumen awal (`front_end.md`):

1. **Enum Kanonik (`snake_case` Bahasa Inggris)**:
   - Database & API hanya menggunakan 1 set enum berbahasa Inggris: `revision_needed`, `partially_disbursed`, `sold_out`, serta `FeedbackStatus` = `submitted | under_review | routed_to_unit | in_progress | closed`. Label Bahasa Indonesia hanya dipetakan di UI.
2. **Tabel Penempatan Struktural (`cabinet_assignments`) + Kewenangan Penunjukan Berjenjang**:
   - Semua jabatan aktif & historis tersimpan di tabel `cabinet_assignments` (`user_id`, `cabinet_id`, `master_position_id`, `field_id`, `compartment_id`, `assigned_by`, `sk_number`, `status: active | ended`, `started_at`, `ended_at`).
   - **Pembagian kewenangan penunjukan:**
     - **Admin Sistem** menempatkan jabatan **Pimpinan & Kepala Unit**: `Ketum`, `Waketum`, `Sekjen`, `Sekum`, `Bendum`, `Kabid`, dan `Kakom`.
     - **Kepala Kompartemen (Kakom)** menunjuk & mencabut **Staff Kompartemen** di unitnya masing-masing (tersimpan ke `cabinet_assignments` dengan `compartment_id` milik Kakom tersebut, wajib Kader Terverifikasi via lookup NIM) **serta** menunjuk & mencabut **Pengelola Proker** (`project_managers`) untuk proker di bawah unitnya.
   - Saat masa bakti berakhir / kabinet diarsipkan, record diubah menjadi `ended` agar **Riwayat Jabatan lintas kabinet** tetap permanen.
3. **Aturan Penutupan Proker Kanonik (`WRK-05` & `WRK-10` Disatukan)**:
   - Urutan status operasional Proker: `draft` -> `planned` -> `ongoing` -> `post_event` -> **`archived`** (hanya oleh **Kakom**).
   - Syarat wajib tutup Proker: (1) **LPJ `approved`**, (2) **seluruh Surat proker tuntas** (`issued` / `completed` / `rejected`), dan (3) **seluruh Pengajuan Dana proker `settled` / `rejected`**. Task Board `Done` bersifat indikator/peringatan lunak.
   - Status akhir resmi adalah **`archived`** (Workspace dikunci Read-Only, histori & roster permanen).
4. **Pemisahan Tegas 3 Entitas Jabatan, Staff/Manager, & Panitia**:
   - `master_positions` (Master Jabatan Struktural Kabinet: `Ketum`, `Waketum`, `Sekjen`, `Sekum`, `Bendum`, `Kabid`, `Kakom`, `Staff`, + jabatan kustom) dikelola **Admin**.
   - `cabinet_assignments` (Penempatan BPH/Kabid/Kakom oleh **Admin**, dan penempatan **Staff** oleh **Kakom** masing-masing).
   - `project_managers` (Penugasan **Pengelola Proker** oleh **Kakom**) & `project_roster` (Daftar **Panitia Proker** oleh **Kakom / Pengelola Proker**). Halaman `ADM-07` lama yang salah menampilkan roster dihapus/dialihkan ke `ADM-05 Tab 2`.
5. **Model Permission All-in-One Murni untuk 7 Layanan Khusus**:
   - Tidak menggunakan granular permission per individu untuk 7 Layanan Khusus. Seluruh **Kakom & Staff aktif** pada kompartemen yang ditunjuk di `cabinet_service_assignments` otomatis memperoleh hak kelola penuh (*All-in-One*).
   - Pengecualian eksplisit hanya pada 2 konfigurasi sistem: `is_system_admin` (akses Panel Admin) dan `lpj_reviewer_scope` (`top_management | sekum | both`).
6. **Status `settled` pada Pengajuan Dana & Pendapatan Agregat Tiket/Medpart**:
   - Setelah seluruh termin dana berstatus `confirmed` (`fully_disbursed`), **Bendum** memiliki aksi resmi **"Tandai Tuntas (`settled`)"** setelah pertanggungjawaban/rekonsiliasi selesai.
   - Pembayaran Tiket (`paid`) & Medpart Berbayar (`payment_verified`) **tidak otomatis** menambah saldo Buku Kas Pusat (`finance_transactions`), melainkan dihitung otomatis secara agregat di Laporan Pendapatan (`FIN-09`) & Bab 5 LPJ. Buku Kas Pusat baru bertambah saat dana benar-benar disetor ke Bendum melalui pencatatan **Setoran Internal (`income`)** + bukti transfer untuk proses rekonsiliasi.
7. **Verifikasi Kader Berbasis Pencocokan NIM Otomatis + Konfirmasi PSDM/Admin**:
   - Mahasiswa **tidak** mengajukan/upload bukti DPO sendiri di Personal Area.
   - Kompartemen Kaderisasi (PSDM) atau Admin menginput/mengimpor data resmi kader ke Database Kader; saat mahasiswa mendaftar akun dengan NIM yang cocok, sistem menandai `pending_verification` (*NIM ditemukan*) agar PSDM/Admin menekan konfirmasi **"Jadikan Akun Kader"** -> status `verified`, e-KTA terbit, dan menu **Keanggotaan** terbuka otomatis.

