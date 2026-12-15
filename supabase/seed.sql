-- ============================================================================
-- HIPMI CENTRAL — Initial Idempotent Seed (PostgreSQL / Supabase)
-- Uses deterministic UUIDs and ON CONFLICT DO NOTHING so re-seeding is safe.
-- ============================================================================

-- ============================================================================
-- 1. 7 TELKOM UNIVERSITY FACULTIES & STUDY PROGRAMS
-- ============================================================================

INSERT INTO public.faculties (id, code, name)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'FIT', 'Fakultas Ilmu Terapan'),
  ('10000000-0000-4000-8000-000000000002', 'FRI', 'Fakultas Rekayasa Industri'),
  ('10000000-0000-4000-8000-000000000003', 'FTE', 'Fakultas Teknik Elektro'),
  ('10000000-0000-4000-8000-000000000004', 'FIF', 'Fakultas Informatika'),
  ('10000000-0000-4000-8000-000000000005', 'FEB', 'Fakultas Ekonomi dan Bisnis'),
  ('10000000-0000-4000-8000-000000000006', 'FKS', 'Fakultas Komunikasi dan Ilmu Sosial'),
  ('10000000-0000-4000-8000-000000000007', 'FIK', 'Fakultas Industri Kreatif')
ON CONFLICT DO NOTHING;

INSERT INTO public.study_programs (id, faculty_id, code, name)
VALUES
  -- FIT
  ('11000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'D3-SI', 'D3 Sistem Informasi'),
  ('11000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'D3-TK', 'D3 Teknologi Komputer'),
  ('11000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'D3-TT', 'D3 Teknik Telekomunikasi'),
  ('11000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'D4-RPLA', 'D4 Rekayasa Perangkat Lunak Aplikasi'),
  ('11000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'D4-SIKC', 'D4 Sistem Informasi Kota Cerdas'),
  -- FRI
  ('11000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', 'S1-TI', 'S1 Teknik Industri'),
  ('11000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000002', 'S1-SI', 'S1 Sistem Informasi'),
  -- FTE
  ('11000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000003', 'S1-TE', 'S1 Teknik Elektro'),
  ('11000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000003', 'S1-TT', 'S1 Teknik Telekomunikasi'),
  -- FIF
  ('11000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000004', 'S1-IF', 'S1 Informatika'),
  ('11000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000004', 'S1-DS', 'S1 Sains Data'),
  -- FEB
  ('11000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000005', 'S1-MBTI', 'S1 Manajemen Bisnis Telekomunikasi & Informatika'),
  ('11000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000005', 'S1-AK', 'S1 Akuntansi'),
  -- FKS
  ('11000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000006', 'S1-IK', 'S1 Ilmu Komunikasi'),
  ('11000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000006', 'S1-AB', 'S1 Administrasi Bisnis'),
  -- FIK
  ('11000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000007', 'S1-DKV', 'S1 Desain Komunikasi Visual'),
  ('11000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000007', 'S1-DI', 'S1 Desain Interior')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 2. ACTIVE CABINET: KABINET ARTHAKARSA 2026/2027
-- ============================================================================

INSERT INTO public.cabinets (
  id,
  name,
  period_label,
  logo_key,
  philosophy,
  vision,
  mission,
  logo_mindmap_items,
  period_start,
  period_end,
  status
)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  'ARTHAKARSA 2026/2027',
  '2026/2027',
  '/assets/assets_logo/logo_ARTHAKARSA.PNG',
  'Artha melambangkan kemakmuran dan nilai ekonomi; Karsa melambangkan tekad kuat, kehendak luhur, dan aksi nyata dalam memajukan wirausaha muda Telkom University.',
  'Mewujudkan HIPMI PT Universitas Telkom sebagai episentrum pengusaha muda berdaya saing global, berintegritas tinggi, dan berkontribusi nyata pada ekosistem ekonomi digital nusantara.',
  '[
    "Mengakselerasi pembinaan kader wirausaha melalui kurikulum praktikal dan inkubasi kolaboratif.",
    "Membangun jejaring sinergis dengan korporasi, investor, dan alumni HIPMI se-Indonesia.",
    "Mengembangkan platform digital HIPMI CENTRAL sebagai pusat operasional dan etalase karya kader.",
    "Menumbuhkan kepekaan sosial dan etika bisnis yang berkelanjutan bagi seluruh anggota."
  ]'::jsonb,
  '[
    {
      "id": "api",
      "name": "Api",
      "category": "left",
      "tag": "SPIRIT & COURAGE",
      "asset": "/assets/assets_pecahan_logo/03_alur_dinamis_kolaborasi_merah.png",
      "description": "Semangat, keberanian, dan dorongan untuk bertindak.",
      "fullPhilosophy": "Melambangkan kobaran semangat pantang menyerah, keberanian mengambil risiko terukur, dan energi progresif mahasiswa wirausaha Telkom University dalam melahirkan inovasi bernilai tambah."
    },
    {
      "id": "daun",
      "name": "Daun",
      "category": "left",
      "tag": "GROWTH & SUSTAINABILITY",
      "asset": "/assets/assets_pecahan_logo/04_lengkung_penopang_keberlanjutan_emas.png",
      "description": "Pertumbuhan, keberlanjutan, dan kontribusi yang berdampak.",
      "fullPhilosophy": "Mencerminkan pertumbuhan bisnis yang organik dan berkesinambungan. Menjaga keseimbangan antara profitabilitas usaha, kelestarian lingkungan, serta kontribusi sosial yang nyata bagi almamater dan masyarakat."
    },
    {
      "id": "gelombang",
      "name": "Gelombang",
      "category": "left",
      "tag": "DYNAMICS & SYNERGY",
      "asset": "/assets/assets_pecahan_logo/04_lengkung_penopang_keberlanjutan_emas.png",
      "description": "Pergerakan, kolaborasi, dan dinamika organisasi.",
      "fullPhilosophy": "Irama gerak organisasi yang lincah dan adaptif terhadap arus disrupsi. Menghubungkan seluruh kompartemen, bidang, alumni, dan pemangku kepentingan dalam satu frekuensi kolaborasi tanpa sekat."
    },
    {
      "id": "sayap",
      "name": "Sayap",
      "category": "right",
      "tag": "INNOVATION & VISION",
      "asset": "/assets/assets_pecahan_logo/02_siluet_arah_pertumbuhan_emas.png",
      "description": "Inovasi, perluasan peluang, dan keberanian melampaui batas.",
      "fullPhilosophy": "Membentangkan sayap eksplorasi wirausaha muda untuk menembus pasar nasional hingga global. Daya cipta inovasi yang bebas membubung tinggi dengan visi visioner ke masa depan ekonomi digital."
    },
    {
      "id": "pilar",
      "name": "Pilar",
      "category": "right",
      "tag": "FOUNDATION & INTEGRITY",
      "asset": "/assets/assets_pecahan_logo/05_lengkung_fondasi_ekosistem_burgundy.png",
      "description": "Fondasi yang kuat, integritas, dan konsistensi dalam berkarya.",
      "fullPhilosophy": "Tiang penyangga organisasi yang kokoh berasaskan tata kelola transparan, akuntabilitas birokrasi, kepatuhan legalitas, dan etika kepemimpinan yang berintegritas tinggi."
    },
    {
      "id": "bintang",
      "name": "Bintang",
      "category": "right",
      "tag": "EXCELLENCE & IMPACT",
      "asset": "/assets/assets_pecahan_logo/01_bintang_nilai_dan_dampak.png",
      "description": "Cita-cita, keunggulan, dan dampak nyata bagi lingkungan sekitar.",
      "fullPhilosophy": "Titik pandu keunggulan moral dan prestasi kader. Menjadi teladan yang menerangi ekosistem kewirausahaan kampus serta menorehkan jejak kemanfaatan nyata yang abadi."
    }
  ]'::jsonb,
  '2026-07-01',
  '2027-06-30',
  'active'
)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 3. 4 BIDANG (FIELDS) & 8 KOMPARTEMEN (COMPARTMENTS)
-- ============================================================================

INSERT INTO public.fields (
  id,
  cabinet_id,
  code,
  name,
  description,
  mandate,
  focus_areas,
  theme_color,
  icon_key,
  sort_order
)
VALUES
  (
    '21000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'B-01',
    'Bidang 1: Organisasi & Kaderisasi',
    'Bertanggung jawab atas manajemen internal organisasi, regenerasi kader, dan tata kelola keanggotaan.',
    'Pilar Tata Kelola, Keanggotaan & Regenerasi Kader',
    '[
      "Regenerasi & Standardisasi Kaderisasi HIPMI Telkom",
      "Manajemen Tata Kelola & Keanggotaan Berkelanjutan",
      "Penguatan Karakter Kepemimpinan Mandiri"
    ]'::jsonb,
    '#5A1722',
    '/assets/asset_bidang/01-bidang-okk.png',
    1
  ),
  (
    '21000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'B-02',
    'Bidang 2: Ekonomi Kreatif & Usaha',
    'Mengembangkan inkubasi bisnis kader, kemandirian finansial, dan program expo komersial.',
    'Pilar Inkubasi Bisnis, Riset Pasar & Komersialisasi',
    '[
      "Inkubasi Produk Bisnis Kreatif Mahasiswa",
      "Penyelenggaraan Expo Komersial & Business Pitching",
      "Akselerasi Pendanaan & Ekosistem Scale-Up"
    ]'::jsonb,
    '#D97706',
    '/assets/asset_bidang/04-bidang-ekraf.png',
    2
  ),
  (
    '21000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    'B-03',
    'Bidang 3: Hubungan Eksternal & Kerjasama',
    'Menjalin kemitraan strategis bersama universitas, korporasi mitra, serta HIPMI BPC/BPD.',
    'Pilar Sinergi Ekosistem, Kerjasama Mitra & BPC/BPD',
    '[
      "Kemitraan Strategis Kampus, BUMN, & Swasta",
      "Harmonisasi Kerjasama HIPMI BPC Bandung & BPD Jabar",
      "Forum Kolaborasi Lintas Organisasi Mahasiswa"
    ]'::jsonb,
    '#1D4ED8',
    '/assets/asset_bidang/02-bidang-eksternal.png',
    3
  ),
  (
    '21000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    'B-04',
    'Bidang 4: Media, Komunikasi & Informasi',
    'Mengelola publikasi, etalase digital, media partner, serta hubungan pers dan masyarakat.',
    'Pilar Publikasi Digital, Hubungan Media & Branding',
    '[
      "Publikasi Citra & Kampanye Digital Organisasi",
      "Pengembangan Sistem Informasi & Platform Central",
      "Kemitraan Media Partner & Hubungan Pers Kampus"
    ]'::jsonb,
    '#7C2D12',
    '/assets/asset_bidang/03-bidang-medkominfo.png',
    4
  )
ON CONFLICT DO NOTHING;

INSERT INTO public.compartments (
  id,
  cabinet_id,
  field_id,
  code,
  name,
  description,
  sort_order
)
VALUES
  (
    '22000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000001',
    'K-01',
    'Kompartemen Kaderisasi',
    'Pengembangan dan pembinaan kader wirausaha baru serta evaluasi keanggotaan.',
    1
  ),
  (
    '22000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000001',
    'K-02',
    'Kompartemen Riset & Tata Kelola',
    'Standardisasi SOP organisasi dan riset tren kewirausahaan kampus.',
    2
  ),
  (
    '22000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000002',
    'K-03',
    'Kompartemen Inkubasi Bisnis',
    'Pendampingan usaha kader pemula melalui workshop, mentorship, dan akses modal.',
    3
  ),
  (
    '22000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000002',
    'K-04',
    'Kompartemen Akselerasi Usaha',
    'Akselerasi pasar dan scaling up usaha kader mature menuju skala regional.',
    4
  ),
  (
    '22000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000003',
    'K-05',
    'Kompartemen Hubungan Kelembagaan',
    'Sinergi dengan Ditmawa, rektorat, ormawa kampus, dan BPC/BPD HIPMI.',
    5
  ),
  (
    '22000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000003',
    'K-06',
    'Kompartemen Kemitraan Strategis',
    'Hubungan sponsorship, korporasi swasta, BUMN, dan jejaring investor.',
    6
  ),
  (
    '22000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000004',
    'K-07',
    'Kompartemen Media & Publikasi',
    'Produksi konten visual, siaran pers, pengelolaan media sosial, dan portal web.',
    7
  ),
  (
    '22000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000000001',
    '21000000-0000-4000-8000-000000000004',
    'K-08',
    'Kompartemen Teknologi Informasi',
    'Pengembangan sistem digital, database organisasi, dan pemeliharaan HIPMI CENTRAL.',
    8
  )
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 4. 8 MASTER POSITIONS
-- ============================================================================

INSERT INTO public.master_positions (id, cabinet_id, title, base_role, level, description)
VALUES
  (
    '23000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Ketua Umum',
    'ketum',
    'BPH',
    'Pimpinan tertinggi kabinet (monitoring penuh seluruh organisasi).'
  ),
  (
    '23000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'Wakil Ketua Umum',
    'waketum',
    'BPH',
    'Pendamping Ketua Umum dengan cakupan monitoring eksekutif setara.'
  ),
  (
    '23000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    'Sekretaris Jenderal',
    'sekjen',
    'BPH',
    'Koordinator lintas bidang dengan cakupan monitoring penuh.'
  ),
  (
    '23000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    'Sekretaris Umum',
    'sekum',
    'BPH',
    'Pengelola pusat persuratan, ceklis kelengkapan surat, alur persetujuan & Ditmawa.'
  ),
  (
    '23000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000001',
    'Bendahara Umum',
    'bendum',
    'BPH',
    'Pengelola buku kas, review RAB, pencairan termin wajib bukti, settlement & laporan fiskal.'
  ),
  (
    '23000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000001',
    'Kepala Bidang',
    'kabid',
    'Bidang',
    'Pemantau seluruh kompartemen & program kerja di bawah 1 Bidang.'
  ),
  (
    '23000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000001',
    'Kepala Kompartemen',
    'kakom',
    'Kompartemen',
    'Pemilik unit: menunjuk Staff Kompartemen, membuat Proker, menunjuk Manager Proker & menutup Proker.'
  ),
  (
    '23000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000000001',
    'Staff Kompartemen',
    'staff',
    'Staff',
    'Pelaksana operasional kompartemen yang ditunjuk Kakom; otomatis mewarisi hak penuh Paket Layanan Khusus unitnya.'
  ),
  (
    '23000000-0000-4000-8000-000000000009',
    '20000000-0000-4000-8000-000000000001',
    'Wakil Sekretaris Umum',
    'sekum',
    'BPH',
    'Wakil pengelola pusat persuratan, ceklis kelengkapan surat, alur persetujuan & Ditmawa (hak akses setara Sekretaris Umum).'
  ),
  (
    '23000000-0000-4000-8000-000000000010',
    '20000000-0000-4000-8000-000000000001',
    'Wakil Bendahara Umum',
    'bendum',
    'BPH',
    'Wakil pengelola buku kas, review RAB, pencairan termin wajib bukti, settlement & laporan fiskal (hak akses setara Bendahara Umum).'
  )
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 5. 7 SPECIAL SERVICE ASSIGNMENTS & CABINET POLICIES
-- ============================================================================

INSERT INTO public.cabinet_service_assignments (id, cabinet_id, service_key, compartment_id)
VALUES
  ('24000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'cadres', '22000000-0000-4000-8000-000000000001'),
  ('24000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'feedback', '22000000-0000-4000-8000-000000000001'),
  ('24000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'achievements', '22000000-0000-4000-8000-000000000007'),
  ('24000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', 'medpart', '22000000-0000-4000-8000-000000000007'),
  ('24000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001', 'articles', '22000000-0000-4000-8000-000000000007'),
  ('24000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000001', 'businesses', '22000000-0000-4000-8000-000000000003'),
  ('24000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000001', 'companies', '22000000-0000-4000-8000-000000000006')
ON CONFLICT DO NOTHING;

INSERT INTO public.cabinet_policies (cabinet_id, lpj_reviewer_scope, ticket_reservation_ttl_sec)
VALUES ('20000000-0000-4000-8000-000000000001', 'both', 180)
ON CONFLICT (cabinet_id) DO NOTHING;

-- ============================================================================
-- 6. CABINET LEADERSHIP PROFILES (KETUM & WAKETUM)
-- ============================================================================

INSERT INTO public.cabinet_leadership_profiles (
  id,
  cabinet_id,
  leader_role,
  display_name,
  role_title,
  sub_role,
  tag,
  faculty_name,
  study_program_name,
  photo_key,
  is_full_body_photo,
  quote,
  duties,
  achievements,
  official_email,
  linkedin_url
)
VALUES
  (
    '25000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'ketum',
    'Reysa Tridesta Caesyar',
    'Ketua Umum',
    'Mandataris Utama Muscab',
    'KETUA UMUM',
    'Fakultas Ilmu Terapan',
    'D4 Sistem Informasi Kota Cerdas (SIKC)',
    '/assets/eca.png',
    true,
    'Menjadikan HIPMI PT Telkom University sebagai rahim lahirnya pengusaha muda berdaya saing global, berkarakter luhur, dan berakar kuat pada nilai kemanfaatan nyata bagi bangsa.',
    '[
      "Pemegang otoritas tertinggi kebijakan strategis dan representasi kelembagaan",
      "Penanggung jawab mutlak pelaksanaan Visi & Misi Kabinet ARTHAKARSA",
      "Pembangun sinergi kemitraan tingkat tinggi dengan Rektorat, Korporasi, & BPC/BPD HIPMI"
    ]'::jsonb,
    '[
      "Inisiator Program Inkubasi ARTHAKARSA Fast-Track",
      "Delegasi HIPMI PT Jawa Barat Youth Business Summit 2025",
      "Founder & CEO EduTech Synergy Nusantara"
    ]'::jsonb,
    'ketum.arthakarsa@hipmitelkom.org',
    'https://linkedin.com'
  ),
  (
    '25000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'waketum',
    'Muhammad Riksa Biantara',
    'Wakil Ketua Umum',
    'Pengarah Operasional Internal & Sinergi Bidang',
    'WAKIL KETUA UMUM',
    'Fakultas Ekonomi dan Bisnis',
    'S1 Administrasi Bisnis (Adbis)',
    '/assets/riksa.png',
    false,
    'Mengorkestrasi tata kelola internal secara adaptif, menjaga sinergi 4 pilar bidang, dan memastikan setiap karya kader berdaya guna secara berkelanjutan.',
    '[
      "Pengendali operasional harian 4 Pilar Bidang dan pembina 8 Kompartemen",
      "Penyelarasan eksekusi program kerja agar tepat mutu, waktu, dan kepatuhan anggaran",
      "Representasi kepemimpinan pengganti mandataris pada forum koordinasi internal-eksternal"
    ]'::jsonb,
    '[
      "Arsitek Standard Operating Procedure (SOP) Digital HIPMI CENTRAL",
      "Best Project Director HIPMI Entrepreneur Fair 2025",
      "Co-Founder GreenLoop Sustainable Packaging"
    ]'::jsonb,
    'waketum.arthakarsa@hipmitelkom.org',
    'https://linkedin.com'
  )
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 7. CMS SITE SETTINGS (HOMEPAGE, ABOUT HISTORY, KADER STAGES, BENEFITS)
-- ============================================================================

INSERT INTO public.cms_site_settings (key, payload)
VALUES
  (
    'homepage',
    '{
      "backdropWord": "ARTHAKARSA",
      "introBadge": "HIPMI PT TELKOM UNIVERSITY",
      "introTitle": "HIPMI PERGURUAN TINGGI TELKOM UNIVERSITY",
      "introDescription": "Organisasi mahasiswa yang menjadi wadah bagi mahasiswa Telkom University untuk bertumbuh, berkolaborasi, dan menciptakan dampak nyata di bidang kewirausahaan.",
      "ctaText": "Kenali Lebih Lanjut",
      "ctaHref": "/tentang-kami",
      "messageTitle": "MENCETAK WIRAUSAHA MUDA BERDAYA SAING",
      "messageLines": ["MENCETAK", "WIRAUSAHA MUDA", "BERDAYA SAING"],
      "bottomMotto": "Menjunjung etika, mengutamakan inovasi, dan berani melampaui batas.",
      "metrics": [
        { "key": "founded_year", "value": 2006, "suffix": "", "label": "TAHUN BERDIRI" },
        { "key": "fields_count", "value": 4, "suffix": "", "label": "BIDANG KERJA" },
        { "key": "compartments_count", "value": 8, "suffix": "", "label": "KOMPARTEMEN" },
        { "key": "active_cadres", "value": 100, "suffix": "+", "label": "KADER AKTIF" }
      ]
    }'::jsonb
  ),
  (
    'about_history',
    '{
      "heroHeadline": "HIPMI Perguruan Tinggi Pertama di Indonesia",
      "heroSummary": "Berawal dari HIPMI-PT IM Telkom sekitar tahun 2006 dengan ±150 anggota binaan BPC HIPMI Kota Bandung, hingga bertransformasi menjadi HIPMI-PT Universitas Telkom pada 18 Desember 2013 untuk mencetak wirausahawan muda pencipta lapangan kerja.",
      "motto": "Pengusaha Pejuang, Pejuang Pengusaha",
      "vision": "Mewujudkan Lingkungan Kekeluargaan HIPMI PT Universitas Telkom sebagai Ekosistem Kewirausahaan Mahasiswa yang Berintegritas, Inklusif, Transparan, Berkelanjutan dalam Mencetak Entrepreneur Muda yang Bertumbuh, Berdaya Saing, dan Berdampak.",
      "missions": [
        { "num": "01", "title": "Pembinaan Kewirausahaan Berkelanjutan", "desc": "Membangun pembinaan kewirausahaan berkelanjutan untuk mendorong kader memulai usaha dan mengembangkan bisnisnya." },
        { "num": "02", "title": "Ekosistem & Kolaborasi Bisnis", "desc": "Membangun ekosistem bisnis melalui kolaborasi antarkader, jejaring alumni, serta pendampingan dan promosi usaha kader." },
        { "num": "03", "title": "Tata Kelola Digital & Akuntabel", "desc": "Mewujudkan tata kelola organisasi yang profesional, transparan, dan akuntabel melalui digitalisasi administrasi, keuangan, pendataan, serta evaluasi organisasi." },
        { "num": "04", "title": "Sinergi Lintas Ekosistem", "desc": "Membangun organisasi yang kolaboratif, progresif, dan berkelanjutan melalui sinergi dengan universitas, alumni, pengusaha, dan komunitas." },
        { "num": "05", "title": "Pemberdayaan Masyarakat & UMKM", "desc": "Memberdayakan masyarakat dan UMKM agar pertumbuhan ekonomi mahasiswa berdampak langsung bagi lingkungan sekitar." }
      ],
      "eras": [
        {
          "id": "2006",
          "period": "2006",
          "label": "Rintisan Pertama",
          "headline": "HIPMI Perguruan Tinggi Pertama di Indonesia",
          "leader": "Didirikan oleh BPC HIPMI Kota Bandung",
          "cabinet": "HIPMI-PT IM Telkom (Periode Awal)",
          "summary": "Berdiri sekitar tahun 2006 di Institut Manajemen Telkom dengan sekitar 150 anggota awal. Menjadi organisasi pengkaderan dan pembinaan wirausahawan mahasiswa pertama di Indonesia di bawah naungan HIPMI.",
          "highlights": [
            { "label": "Tahun Berdiri", "value": "~2006" },
            { "label": "Anggota Awal", "value": "±150 Orang" },
            { "label": "Status Sejarah", "value": "HIPMI-PT #1 RI" }
          ],
          "programs": [
            "Pembinaan Entrepreneur Teoritis & Praktis",
            "Rintisan Pengkaderan Mahasiswa",
            "Afiliasi BPC HIPMI Kota Bandung"
          ],
          "sourceNote": "Data Internal HIPMI-PT Universitas Telkom, 2013–2014"
        },
        {
          "id": "2011-2013",
          "period": "2011 – 2013",
          "label": "Prestasi & Supermassive",
          "headline": "HIPMI-PT Terbaik Jabar & Nasional",
          "leader": "Ketua: Dwi Okta (Ilmu Komunikasi, IM Telkom)",
          "cabinet": "Kabinet Supermassive (2012–2013)",
          "summary": "Pada periode 2011–2013 meraih penghargaan sebagai HIPMI-PT terbaik tingkat Jawa Barat dan Nasional. Seleksi masuk tergolong paling kompetitif di IM Telkom: dari 470 pendaftar, hanya 100 kader terpilih melalui serangkaian tes menantang.",
          "highlights": [
            { "label": "Pendaftar Seleksi", "value": "470 Orang" },
            { "label": "Kader Terpilih", "value": "100 Orang" },
            { "label": "Penghargaan", "value": "Terbaik Jabar & RI" }
          ],
          "programs": [
            "Young Entrepreneur Camp (YEC)",
            "Business Challenge",
            "School Manager",
            "Gathering Pengusaha"
          ],
          "sourceNote": "Data Internal HIPMI-PT Universitas Telkom, 2013–2014"
        },
        {
          "id": "2013-now",
          "period": "18 Des 2013 – Kini",
          "label": "Era Universitas Telkom",
          "headline": "Transformasi Menjadi HIPMI-PT Universitas Telkom",
          "leader": "Ketua Pertama Era Tel-U: Ragil M Kamal",
          "cabinet": "Kabinet Double Degree (18 Desember 2013) hingga ARTHAKARSA",
          "summary": "Penggabungan IT Telkom, IM Telkom, Politeknik Telkom, dan STISI menjadi Universitas Telkom melahirkan HIPMI-PT Universitas Telkom pada 18 Desember 2013. Kabinet Double Degree memperbarui struktur jabatan dan program kerja untuk mencetak wirausahawan siap bersaing.",
          "highlights": [
            { "label": "Hari Jadi Tel-U", "value": "18 Des 2013" },
            { "label": "Entitas Gabungan", "value": "4 Institusi" },
            { "label": "Masa Kaderisasi", "value": "4 Tahun" }
          ],
          "programs": [
            "Revisi Struktur & Program Kabinet",
            "Kaderisasi Berjenjang 4 Tahun",
            "Inkubasi Bisnis Mahasiswa Lintas Fakultas"
          ],
          "sourceNote": "Arsip Transformasi Kelembagaan HIPMI-PT Universitas Telkom"
        }
      ],
      "alumniBrands": [
        { "name": "DriverBDG", "sector": "Transportasi & Layanan Lokal" },
        { "name": "Mister Tako", "sector": "Kuliner & F&B" },
        { "name": "Doramen", "sector": "Kuliner & F&B" },
        { "name": "Oleh-oleh Indonesia", "sector": "Ritel & Produk Lokal" }
      ],
      "institutionalHierarchy": [
        { "level": "Nasional", "name": "BPP HIPMI", "desc": "Badan Pengurus Pusat di Jakarta." },
        { "level": "Provinsi", "name": "BPD HIPMI Jabar", "desc": "Koordinasi 27 kab/kota di Jawa Barat." },
        { "level": "Cabang Pembina", "name": "BPC Kab. Bandung / Kota Bandung", "desc": "Induk pembina operasional HIPMI-PT." },
        { "level": "Badan Otonom", "name": "HIPMI-PT Universitas Telkom", "desc": "Bermitra dengan Ditmawa Telkom University.", "highlight": true }
      ]
    }'::jsonb
  ),
  (
    'kader_stages',
    '[
      {
        "id": "stage-1",
        "year": "Tahun ke-1 & 2",
        "semester": "Semester 1 – 4",
        "role": "Anggota Departemen",
        "status": "Anggota Aktif",
        "summary": "Mahasiswa baru (maba) yang ingin bergabung wajib mengikuti Young Entrepreneur Camp (YEC) sebagai gerbang pembinaan awal sebelum resmi menjadi anggota departemen.",
        "requirement": "Wajib lulus Young Entrepreneur Camp (YEC)"
      },
      {
        "id": "stage-2",
        "year": "Tahun ke-3",
        "semester": "Semester 5 – 7",
        "role": "Pengurus Organisasi",
        "status": "Anggota Aktif",
        "summary": "Setelah menempuh proses kaderisasi, anggota di tahun ketiga dipercaya menjadi pengurus yang merancang dan mengeksekusi program kerja kewirausahaan.",
        "requirement": "Melalui proses kaderisasi kepengurusan"
      },
      {
        "id": "stage-3",
        "year": "Tahun ke-4",
        "semester": "Semester 8+",
        "role": "Badan Kehormatan",
        "status": "Anggota Tidak Aktif",
        "summary": "Satu tahun masa pengabdian lanjutan sebagai pengawas moral, penasihat strategis, dan penjaga marwah organisasi sebelum resmi purna tugas.",
        "requirement": "Purna kepengurusan aktif (masa transisi 1 tahun)"
      },
      {
        "id": "stage-4",
        "year": "Pasca Tahun ke-4",
        "semester": "Lulus",
        "role": "Ikatan Alumni",
        "status": "Anggota Tidak Aktif",
        "summary": "Lulus dari keanggotaan aktif dan bergabung dalam jejaring Ikatan Alumni HIPMI-PT Universitas Telkom sebagai mentor, mitra bisnis, dan investor.",
        "requirement": "Menyelesaikan masa Badan Kehormatan"
      }
    ]'::jsonb
  ),
  (
    'benefits',
    '[
      {
        "id": "b-01",
        "pill": "Mentoring 1-on-1",
        "stamp": "ARTHAKARSA · PILAR 01",
        "metric": "1-on-1",
        "metricLabel": "Pendampingan Praktisi",
        "title": "Dibimbing langsung menjadi pengusaha berdaya saing.",
        "description": "Belajar dari praktisi bisnis dan CEO alumni HIPMI—dari validasi produk siap jual (MVP), strategi harga, hingga arus kas.",
        "highlights": ["Kurikulum MVP", "Mentor Beromzet", "Bedah Studi Kasus"],
        "iconVariant": "mentoring",
        "ctaLabel": "Ikuti Program Mentoring",
        "ctaHref": "/daftar"
      },
      {
        "id": "b-02",
        "pill": "Jejaring Nasional",
        "stamp": "ARTHAKARSA · PILAR 02",
        "metric": "34",
        "metricLabel": "Provinsi Terhubung",
        "title": "Akses relasi bisnis & forum investor tanpa batas.",
        "description": "Gerbang menuju ekosistem wirausaha mahasiswa terbesar dari BPC Kab. Bandung, BPD Jabar, hingga BPP HIPMI se-Indonesia.",
        "highlights": ["Business Matching", "Sinergi Supply Chain", "Temu Investor"],
        "iconVariant": "network",
        "ctaLabel": "Jelajahi Ekosistem",
        "ctaHref": "/daftar"
      },
      {
        "id": "b-03",
        "pill": "Scale Up & Legalitas",
        "stamp": "ARTHAKARSA · PILAR 03",
        "metric": "360°",
        "metricLabel": "Akselerasi Bisnis",
        "title": "Kembangkan omzet, etalase digital, dan izin resmi.",
        "description": "Naikkan skala pasar lewat etalase prioritas HIPMI CENTRAL, panggung expo tahunan, pendampingan NIB/HAKI, dan akses modal.",
        "highlights": ["Etalase Prioritas", "NIB & HAKI", "Panggung Expo"],
        "iconVariant": "growth",
        "ctaLabel": "Akselerasi Bisnismu",
        "ctaHref": "/daftar"
      }
    ]'::jsonb
  )
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- 8. MEDPART PACKAGES (3 CANONICAL PACKAGES)
-- ============================================================================

INSERT INTO public.medpart_packages (
  id,
  name,
  type,
  price,
  benefits,
  requirements,
  qris_image_key,
  qris_note,
  is_active
)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    'Paket Komunitas',
    'Gratis',
    0,
    '[
      "Penayangan 1x Instagram Story resmi @hipmitelkom",
      "Pencantuman logo HIPMI PT Telkom University pada poster & media publikasi",
      "Barter promosi silang antar kanal organisasi mahasiswa"
    ]'::jsonb,
    'Khusus Ormawa, BEM, Himpunan, atau UKM Telkom University; wajib follow akun resmi HIPMI Telkom dan melakukan barter publikasi.',
    NULL,
    NULL,
    true
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'Paket Reguler',
    'Berbayar',
    150000,
    '[
      "Penayangan 2x Instagram Story & 1x Instagram Feed resmi @hipmitelkom",
      "Penayangan agenda acara pada portal publik HIPMI CENTRAL",
      "Prioritas review konten maksimal 1x24 jam oleh tim Medkom"
    ]'::jsonb,
    'Melampirkan poster kegiatan siap tayang dan bukti transfer pembayaran QRIS resmi HIPMI PT Telkom University.',
    NULL,
    'QRIS Resmi HIPMI PT Telkom University — Sertakan kode tracking pada berita transfer',
    true
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'Paket Eksklusif',
    'Berbayar',
    300000,
    '[
      "Penayangan 3x Instagram Story, 2x Feed Utama, & 1x Reels Teaser",
      "Artikel liputan eksklusif di laman Warta HIPMI CENTRAL",
      "Broadcast informasi ke jaringan komunitas wirausaha muda kampus"
    ]'::jsonb,
    'Melampirkan poster kegiatan, press release atau materi publikasi, serta bukti pembayaran QRIS minimal H-5 tanggal tayang.',
    NULL,
    'QRIS Resmi HIPMI PT Telkom University — Paket Prioritas Eksklusif',
    true
  )
ON CONFLICT (id) DO NOTHING;
