"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PublicShell } from "@/components/layout/public-shell";
import { DecorativeLines } from "@/components/ui/decorative-lines";
import {
  ArrowRight,
  Award,
  Building,
  Compass,
  ExternalLink,
  GraduationCap,
  Handshake,
  Layers,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Users,
} from "lucide-react";

interface HistoryEra {
  id: string;
  period: string;
  label: string;
  headline: string;
  leader: string;
  cabinet: string;
  summary: string;
  highlights: { label: string; value: string }[];
  programs: string[];
  sourceNote: string;
}

const HISTORY_ERAS: HistoryEra[] = [
  {
    id: "2006",
    period: "2006",
    label: "Rintisan Pertama",
    headline: "HIPMI Perguruan Tinggi Pertama di Indonesia",
    leader: "Didirikan oleh BPC HIPMI Kota Bandung",
    cabinet: "HIPMI-PT IM Telkom (Periode Awal)",
    summary:
      "Berdiri sekitar tahun 2006 di Institut Manajemen Telkom dengan sekitar 150 anggota awal. Menjadi organisasi pengkaderan dan pembinaan wirausahawan mahasiswa pertama di Indonesia di bawah naungan HIPMI.",
    highlights: [
      { label: "Tahun Berdiri", value: "~2006" },
      { label: "Anggota Awal", value: "±150 Orang" },
      { label: "Status Sejarah", value: "HIPMI-PT #1 RI" },
    ],
    programs: [
      "Pembinaan Entrepreneur Teoritis & Praktis",
      "Rintisan Pengkaderan Mahasiswa",
      "Afiliasi BPC HIPMI Kota Bandung",
    ],
    sourceNote: "Data Internal HIPMI-PT Universitas Telkom, 2013–2014",
  },
  {
    id: "2011-2013",
    period: "2011 – 2013",
    label: "Prestasi & Supermassive",
    headline: "HIPMI-PT Terbaik Jabar & Nasional",
    leader: "Ketua: Dwi Okta (Ilmu Komunikasi, IM Telkom)",
    cabinet: "Kabinet Supermassive (2012–2013)",
    summary:
      "Pada periode 2011–2013 meraih penghargaan sebagai HIPMI-PT terbaik tingkat Jawa Barat dan Nasional. Seleksi masuk tergolong paling kompetitif di IM Telkom: dari 470 pendaftar, hanya 100 kader terpilih melalui serangkaian tes menantang.",
    highlights: [
      { label: "Pendaftar Seleksi", value: "470 Orang" },
      { label: "Kader Terpilih", value: "100 Orang" },
      { label: "Penghargaan", value: "Terbaik Jabar & RI" },
    ],
    programs: [
      "Young Entrepreneur Camp (YEC)",
      "Business Challenge",
      "School Manager",
      "Gathering Pengusaha",
    ],
    sourceNote: "Data Internal HIPMI-PT Universitas Telkom, 2013–2014",
  },
  {
    id: "2013-now",
    period: "18 Des 2013 – Kini",
    label: "Era Universitas Telkom",
    headline: "Transformasi Menjadi HIPMI-PT Universitas Telkom",
    leader: "Ketua Pertama Era Tel-U: Ragil M Kamal",
    cabinet: "Kabinet Double Degree (18 Desember 2013) hingga ARTHAKARSA",
    summary:
      "Penggabungan IT Telkom, IM Telkom, Politeknik Telkom, dan STISI menjadi Universitas Telkom melahirkan HIPMI-PT Universitas Telkom pada 18 Desember 2013. Kabinet Double Degree memperbarui struktur jabatan dan program kerja untuk mencetak wirausahawan siap bersaing.",
    highlights: [
      { label: "Hari Jadi Tel-U", value: "18 Des 2013" },
      { label: "Entitas Gabungan", value: "4 Institusi" },
      { label: "Masa Kaderisasi", value: "4 Tahun" },
    ],
    programs: [
      "Revisi Struktur & Program Kabinet",
      "Kaderisasi Berjenjang 4 Tahun",
      "Inkubasi Bisnis Mahasiswa Lintas Fakultas",
    ],
    sourceNote: "Arsip Transformasi Kelembagaan HIPMI-PT Universitas Telkom",
  },
];

interface KaderStage {
  id: string;
  year: string;
  semester: string;
  role: string;
  status: "Anggota Aktif" | "Anggota Tidak Aktif";
  summary: string;
  requirement: string;
}

const KADER_STAGES: KaderStage[] = [
  {
    id: "stage-1",
    year: "Tahun ke-1 & 2",
    semester: "Semester 1 – 4",
    role: "Anggota Departemen",
    status: "Anggota Aktif",
    summary:
      "Mahasiswa baru (maba) yang ingin bergabung wajib mengikuti Young Entrepreneur Camp (YEC) sebagai gerbang pembinaan awal sebelum resmi menjadi anggota departemen.",
    requirement: "Wajib lulus Young Entrepreneur Camp (YEC)",
  },
  {
    id: "stage-2",
    year: "Tahun ke-3",
    semester: "Semester 5 – 7",
    role: "Pengurus Organisasi",
    status: "Anggota Aktif",
    summary:
      "Setelah menempuh proses kaderisasi, anggota di tahun ketiga dipercaya menjadi pengurus yang merancang dan mengeksekusi program kerja kewirausahaan.",
    requirement: "Melalui proses kaderisasi kepengurusan",
  },
  {
    id: "stage-3",
    year: "Tahun ke-4",
    semester: "Semester 8+",
    role: "Badan Kehormatan",
    status: "Anggota Tidak Aktif",
    summary:
      "Satu tahun masa pengabdian lanjutan sebagai pengawas moral, penasihat strategis, dan penjaga marwah organisasi sebelum resmi purna tugas.",
    requirement: "Purna kepengurusan aktif (masa transisi 1 tahun)",
  },
  {
    id: "stage-4",
    year: "Pasca Tahun ke-4",
    semester: "Lulus",
    role: "Ikatan Alumni",
    status: "Anggota Tidak Aktif",
    summary:
      "Lulus dari keanggotaan aktif dan bergabung dalam jejaring Ikatan Alumni HIPMI-PT Universitas Telkom sebagai mentor, mitra bisnis, dan investor.",
    requirement: "Menyelesaikan masa Badan Kehormatan",
  },
];

const MISI_ITEMS = [
  {
    num: "01",
    title: "Pembinaan Kewirausahaan Berkelanjutan",
    desc: "Membangun pembinaan kewirausahaan berkelanjutan untuk mendorong kader memulai usaha dan mengembangkan bisnisnya.",
    icon: GraduationCap,
  },
  {
    num: "02",
    title: "Ekosistem & Kolaborasi Bisnis",
    desc: "Membangun ekosistem bisnis melalui kolaborasi antarkader, jejaring alumni, serta pendampingan dan promosi usaha kader.",
    icon: Store,
  },
  {
    num: "03",
    title: "Tata Kelola Digital & Akuntabel",
    desc: "Mewujudkan tata kelola organisasi yang profesional, transparan, dan akuntabel melalui digitalisasi administrasi, keuangan, pendataan, serta evaluasi organisasi.",
    icon: Layers,
  },
  {
    num: "04",
    title: "Sinergi Lintas Ekosistem",
    desc: "Membangun organisasi yang kolaboratif, progresif, dan berkelanjutan melalui sinergi dengan universitas, alumni, pengusaha, dan komunitas.",
    icon: Handshake,
  },
  {
    num: "05",
    title: "Pemberdayaan Masyarakat & UMKM",
    desc: "Memberdayakan masyarakat dan UMKM agar pertumbuhan ekonomi mahasiswa berdampak langsung bagi lingkungan sekitar.",
    icon: Users,
  },
];

const ALUMNI_BRANDS = [
  { name: "DriverBDG", sector: "Transportasi & Layanan Lokal" },
  { name: "Mister Tako", sector: "Kuliner & F&B" },
  { name: "Doramen", sector: "Kuliner & F&B" },
  { name: "Oleh-oleh Indonesia", sector: "Ritel & Produk Lokal" },
];

export default function AboutPage() {
  const shouldReduceMotion = useReducedMotion();
  const [activeEraIdx, setActiveEraIdx] = useState<number>(0);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);

  const activeEra = HISTORY_ERAS[activeEraIdx];
  const activeStage = KADER_STAGES[activeStageIdx];

  const sectionReveal = shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 24 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.15 },
        transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
      };

  const panelTransition = shouldReduceMotion
    ? { duration: 0 }
    : { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <PublicShell>
      <div className="space-y-14 sm:space-y-24 pb-16 sm:pb-24 overflow-hidden">
        {/* ========================================================
            1. HERO EDITORIAL: Identitas & Tonggak Sejarah
           ======================================================== */}
        <section className="relative pt-6 pb-12 sm:py-20 border-b border-wine-950/10 bg-gradient-to-b from-[#FCF8F6] via-[#FAF3F0] to-[#FFFFFF]">
          <DecorativeLines
            variant="contour"
            className="inset-0 w-full h-full opacity-30 pointer-events-none"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left: Editorial Copy */}
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                className="lg:col-span-7 space-y-5"
              >
                <h1 className="font-serif text-2xl sm:text-5xl lg:text-[3.25rem] font-extrabold text-wine-950 tracking-[-0.025em] leading-[1.12]">
                  HIPMI Perguruan Tinggi{" "}
                  <span className="text-brand-burgundy italic">
                    Pertama di Indonesia
                  </span>
                </h1>

                <p className="font-ui text-sm sm:text-base text-neutral-dark leading-relaxed max-w-[60ch]">
                  Berawal dari <strong>HIPMI-PT IM Telkom</strong> sekitar tahun{" "}
                  <span className="tabular-nums font-semibold">2006</span>{" "}
                  dengan ±150 anggota binaan BPC HIPMI Kota Bandung, hingga
                  bertransformasi menjadi{" "}
                  <strong>HIPMI-PT Universitas Telkom</strong> pada{" "}
                  <span className="tabular-nums font-semibold">
                    18 Desember 2013
                  </span>{" "}
                  untuk mencetak wirausahawan muda pencipta lapangan kerja.
                </p>

                {/* Key Historical Stats Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 pt-2 max-w-xl">
                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white border border-gold-300/70 shadow-sm">
                    <span className="font-serif text-lg sm:text-3xl font-extrabold text-brand-burgundy tabular-nums block">
                      2006
                    </span>
                    <span className="text-[11px] sm:text-xs font-medium text-neutral-dark">
                      Berdiri di IM Telkom
                    </span>
                  </div>
                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white border border-gold-300/70 shadow-sm">
                    <span className="font-serif text-lg sm:text-3xl font-extrabold text-brand-burgundy tabular-nums block">
                      470→100
                    </span>
                    <span className="text-[11px] sm:text-xs font-medium text-neutral-dark">
                      Seleksi Ketat Kader
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white border border-gold-300/70 shadow-sm flex sm:block items-center justify-between gap-2">
                    <span className="font-serif text-lg sm:text-3xl font-extrabold text-brand-burgundy tabular-nums block">
                      4 Tahun
                    </span>
                    <span className="text-[11px] sm:text-xs font-medium text-neutral-dark">
                      Masa Kaderisasi
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* Right: Dual Emblem Editorial Card */}
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="lg:col-span-5"
              >
                <div className="rounded-xl sm:rounded-3xl bg-[#19060B] text-[#FDF7F2] p-4 sm:p-8 shadow-2xl border border-[#E8B577]/25 space-y-5 sm:space-y-6 relative overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="hidden sm:block pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#E8B577]/15 blur-2xl"
                  />

                  <div className="flex items-center justify-center gap-5 sm:gap-8 relative z-10">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 relative rounded-2xl bg-[#FDF7F2] p-2.5 shadow-md">
                        <Image
                          src="/assets/assets_logo/logo_hipmi.png"
                          alt="Logo Resmi HIPMI"
                          fill
                          className="object-contain p-1.5"
                          priority
                        />
                      </div>
                      <span className="font-serif font-bold text-[11px] text-[#E8B577] tracking-wider">
                        HIPMI PT TEL-U
                      </span>
                    </div>

                    <span className="text-xs font-mono font-bold text-[#E8B577]/60">
                      ✕
                    </span>

                    <div className="flex flex-col items-center gap-2">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 relative rounded-2xl bg-[#3D0F16] border border-[#E8B577]/35 p-2.5 shadow-md">
                        <Image
                          src="/assets/assets_logo/logo_ARTHAKARSA.PNG"
                          alt="Logo Kabinet ARTHAKARSA"
                          fill
                          className="object-contain p-2"
                          priority
                        />
                      </div>
                      <span className="font-serif font-bold text-[11px] text-[#FDF7F2] tracking-wider">
                        ARTHAKARSA
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-[#FDF7F2]/15 pt-4 text-center space-y-1 relative z-10">
                    <p className="font-serif italic text-base sm:text-lg text-[#E8B577]">
                      &ldquo;Pengusaha Pejuang, Pejuang Pengusaha&rdquo;
                    </p>
                    <p className="text-xs text-[#E7DDD5]/80">
                      Bukan hanya unggul di bidang entrepreneurial, tetapi juga
                      tertib dan profesional dalam berorganisasi.
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ========================================================
            2. JEJAK SEJARAH INTERAKTIF (Animated Era Switcher)
           ======================================================== */}
        <motion.section
          {...sectionReveal}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-wine-950/10 pb-5">
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-serif text-2xl sm:text-4xl font-extrabold text-wine-950 tracking-tight">
                Jejak Sejarah &amp;{" "}
                <span className="text-brand-burgundy italic">
                  Transformasi Organisasi
                </span>
              </h2>
              <p className="font-ui text-xs sm:text-sm text-neutral-dark">
                Pilih lini masa untuk menelusuri perjalanan dari rintisan IM
                Telkom hingga menjadi HIPMI-PT Universitas Telkom.
              </p>
            </div>

            {/* Era Selector Tabs */}
            <div
              role="tablist"
              aria-label="Lini masa sejarah HIPMI PT Telkom"
              className="flex flex-wrap gap-2"
            >
              {HISTORY_ERAS.map((era, idx) => {
                const isActive = idx === activeEraIdx;
                return (
                  <button
                    key={era.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveEraIdx(idx)}
                    className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:outline-none ${
                      isActive
                        ? "bg-brand-burgundy text-white shadow-md"
                        : "bg-surface-ivory text-wine-950 border border-gold-300/70 hover:bg-gold-50"
                    }`}
                  >
                    {era.period}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Animated Content Panel (Enter/Exit) */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeEra.id}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={panelTransition}
              className="rounded-xl sm:rounded-3xl bg-white border border-gold-300/70 shadow-lg p-4 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-start"
            >
              {/* Left: Narrative */}
              <div className="lg:col-span-7 space-y-5">
                <div className="space-y-1.5">
                  <span className="inline-block px-3 py-1 rounded-full bg-surface-ivory border border-gold-300 text-[11px] font-semibold text-brand-burgundy">
                    {activeEra.cabinet}
                  </span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 leading-snug">
                    {activeEra.headline}
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-gold-700">
                    {activeEra.leader}
                  </p>
                </div>

                <p className="font-ui text-sm text-neutral-dark leading-relaxed max-w-[65ch]">
                  {activeEra.summary}
                </p>

                <div className="space-y-2 pt-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-wine-950 block">
                    Program &amp; Tonggak Kunci:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {activeEra.programs.map((prog) => (
                      <span
                        key={prog}
                        className="px-3 py-1.5 rounded-full bg-[#F8EFF1] text-brand-darkWine text-xs font-medium"
                      >
                        {prog}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="text-[11px] text-neutral-secondary italic pt-2 border-t border-wine-950/10">
                  Sumber: {activeEra.sourceNote}
                </p>
              </div>

              {/* Right: Highlights Bento */}
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3.5">
                {activeEra.highlights.map((h) => (
                  <div
                    key={h.label}
                    className="p-4 sm:p-5 rounded-2xl bg-[#FDF7F2] border border-gold-300/60 flex flex-col justify-between"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-secondary">
                      {h.label}
                    </span>
                    <span className="font-serif text-2xl sm:text-3xl font-extrabold text-brand-burgundy tabular-nums mt-1">
                      {h.value}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.section>

        {/* ========================================================
            3. VISI & MISI (Dark Wine Editorial Split)
           ======================================================== */}
        <motion.section
          {...sectionReveal}
          className="relative py-14 sm:py-20 bg-[#19060B] text-[#FDF7F2] overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_50%_at_25%_30%,rgba(90,23,34,0.55),transparent_75%)]"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left: VISI */}
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-28">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FDF7F2]/10 text-[#E8B577] text-xs font-semibold">
                <Target className="w-3.5 h-3.5" />
                <span>Visi &amp; Misi HIPMI-PT Tel-U</span>
              </div>

              <h2 className="font-serif text-2xl sm:text-4xl font-extrabold leading-tight">
                Arah Gerak{" "}
                <span className="text-[#E8B577] italic">
                  Ekosistem Kewirausahaan
                </span>
              </h2>

              <blockquote className="p-6 sm:p-7 rounded-2xl bg-[#2C0E16] border border-[#E8B577]/30 space-y-3">
                <span className="text-xs font-bold uppercase tracking-widest text-[#E8B577] block">
                  Visi
                </span>
                <p className="font-serif text-base sm:text-xl leading-relaxed text-[#FDF7F2]">
                  &ldquo;Mewujudkan Lingkungan Kekeluargaan HIPMI PT Universitas
                  Telkom sebagai Ekosistem Kewirausahaan Mahasiswa yang
                  Berintegritas, Inklusif, Transparan, Berkelanjutan dalam
                  Mencetak Entrepreneur Muda yang Bertumbuh, Berdaya Saing, dan
                  Berdampak.&rdquo;
                </p>
              </blockquote>
            </div>

            {/* Right: 5 MISI */}
            <div className="lg:col-span-7 space-y-3.5">
              <span className="text-xs font-bold uppercase tracking-widest text-[#E8B577] block mb-2">
                5 Misi Strategis
              </span>

              {MISI_ITEMS.map((misi, idx) => {
                const IconComp = misi.icon;
                return (
                  <motion.div
                    key={misi.num}
                    initial={shouldReduceMotion ? false : { opacity: 0, x: 16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.4,
                      delay: shouldReduceMotion ? 0 : idx * 0.06,
                    }}
                    className="p-4 sm:p-5 rounded-2xl bg-[#FDF7F2] text-[#171313] flex items-start gap-4 shadow-md"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#F2E5E8] text-brand-burgundy flex items-center justify-center shrink-0 mt-0.5">
                      <IconComp className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-brand-burgundy tabular-nums">
                          {misi.num}
                        </span>
                        <h3 className="font-serif font-bold text-base sm:text-lg text-wine-950">
                          {misi.title}
                        </h3>
                      </div>
                      <p className="font-ui text-xs sm:text-sm text-[#524644] leading-relaxed">
                        {misi.desc}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </motion.section>

        {/* ========================================================
            4. JENJANG KADERISASI 4 TAHUN & REKAM JEJAK BISNIS
           ======================================================== */}
        <motion.section
          {...sectionReveal}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10"
        >
          <div className="max-w-2xl space-y-2">
            <h2 className="font-serif text-2xl sm:text-4xl font-extrabold text-wine-950 tracking-tight">
              Jenjang Kaderisasi{" "}
              <span className="text-brand-burgundy italic">4 Tahun</span>
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark">
              Alur pembinaan terstruktur sejak mahasiswa baru mengikuti Young
              Entrepreneur Camp (YEC) hingga menjadi bagian dari Ikatan Alumni.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: 4 Interactive Stage Selector Buttons */}
            <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-2.5">
              {KADER_STAGES.map((stage, idx) => {
                const isSelected = idx === activeStageIdx;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setActiveStageIdx(idx)}
                    className={`min-h-[56px] p-4 rounded-2xl text-left transition-all cursor-pointer border focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:outline-none ${
                      isSelected
                        ? "bg-brand-burgundy text-white border-brand-burgundy shadow-md"
                        : "bg-white text-wine-950 border-gold-300/70 hover:bg-surface-ivory"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          isSelected ? "text-[#E8B577]" : "text-gold-700"
                        }`}
                      >
                        {stage.year}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          isSelected
                            ? "bg-white/15 text-white"
                            : "bg-surface-ivory text-neutral-dark"
                        }`}
                      >
                        {stage.status}
                      </span>
                    </div>
                    <p className="font-serif font-bold text-sm sm:text-base mt-1">
                      {stage.role}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Right: Animated Stage Detail + Alumni Brands */}
            <div className="lg:col-span-7 space-y-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStage.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={panelTransition}
                  className="p-4 sm:p-8 rounded-xl sm:rounded-3xl bg-[#FDF7F2] border border-gold-300/80 shadow-md space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full bg-brand-darkWine text-white text-xs font-semibold">
                      {activeStage.year} ({activeStage.semester})
                    </span>
                    <span className="text-xs font-semibold text-brand-burgundy">
                      Status: {activeStage.status}
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl font-bold text-wine-950">
                    {activeStage.role}
                  </h3>

                  <p className="font-ui text-sm text-neutral-dark leading-relaxed">
                    {activeStage.summary}
                  </p>

                  <div className="pt-3 border-t border-wine-950/10 flex items-center gap-2 text-xs font-medium text-brand-burgundy">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Syarat Tahap: {activeStage.requirement}</span>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Bisnis Lahir dari Kader */}
              <div className="p-4 sm:p-6 rounded-xl sm:rounded-3xl bg-white border border-gold-300/70 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif font-bold text-lg text-wine-950">
                      Karya Bisnis yang Lahir dari Kader
                    </h3>
                    <p className="text-xs text-neutral-dark">
                      Contoh usaha nyata yang dirintis dari ekosistem HIPMI-PT
                      Universitas Telkom.
                    </p>
                  </div>
                  <Link
                    href="/karya-kader/bisnis"
                    className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Lihat Etalase</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {ALUMNI_BRANDS.map((brand) => (
                    <div
                      key={brand.name}
                      className="p-3.5 rounded-2xl bg-surface-ivory border border-gold-300/60"
                    >
                      <p className="font-serif font-bold text-sm text-wine-950">
                        {brand.name}
                      </p>
                      <p className="text-[11px] text-neutral-dark mt-0.5">
                        {brand.sector}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ========================================================
            5. FILOSOFI LAMBANG & STRUKTUR KELEMBAGAAN
           ======================================================== */}
        <motion.section
          {...sectionReveal}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8"
        >
          {/* Filosofi Lambang */}
          <div className="lg:col-span-6 rounded-xl sm:rounded-3xl bg-white border border-gold-300/70 shadow-md p-4 sm:p-8 space-y-5">
            <div className="flex items-center gap-4 border-b border-wine-950/10 pb-4">
              <div className="w-16 h-16 relative rounded-2xl bg-surface-ivory border border-gold-300 p-2 shrink-0">
                <Image
                  src="/assets/assets_logo/logo_hipmi.png"
                  alt="Lambang Resmi HIPMI"
                  fill
                  className="object-contain p-1.5"
                />
              </div>
              <div>
                <h3 className="font-serif font-bold text-xl text-wine-950">
                  Filosofi Lambang HIPMI
                </h3>
                <p className="text-xs text-neutral-dark">
                  Simbol ketangguhan dan kemakmuran pengusaha pejuang.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {[
                {
                  title: "Keris Luk Tiga",
                  desc: "Keperkasaan, ketajaman intuisi bisnis, dan keberanian pantang menyerah.",
                },
                {
                  title: "Pohon Beringin",
                  desc: "Kekuatan moral, persatuan yang mengayomi, dan keteduhan ekonomi.",
                },
                {
                  title: "Padi, Kapas & Emas",
                  desc: "Kemakmuran berkeadilan dan kemandirian ekonomi bangsa.",
                },
              ].map((item, idx) => (
                <div
                  key={item.title}
                  className="p-3.5 rounded-2xl bg-surface-ivory/80 flex items-start gap-3"
                >
                  <span className="w-6 h-6 rounded-lg bg-brand-burgundy text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <div>
                    <strong className="font-serif text-sm text-wine-950 block">
                      {item.title}
                    </strong>
                    <p className="text-xs text-neutral-dark mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Peta Sinergi Kelembagaan */}
          <div className="lg:col-span-6 rounded-xl sm:rounded-3xl bg-white border border-gold-300/70 shadow-md p-4 sm:p-8 space-y-5 flex flex-col justify-between">
            <div className="space-y-2">
              <h3 className="font-serif font-bold text-xl text-wine-950">
                Sinergi Kelembagaan HIPMI
              </h3>
              <p className="text-xs sm:text-sm text-neutral-dark">
                Struktur berjenjang yang menghubungkan kampus Universitas Telkom
                dengan ekosistem pengusaha nasional.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  level: "Nasional",
                  name: "BPP HIPMI",
                  desc: "Badan Pengurus Pusat di Jakarta.",
                },
                {
                  level: "Provinsi",
                  name: "BPD HIPMI Jabar",
                  desc: "Koordinasi 27 kab/kota di Jawa Barat.",
                },
                {
                  level: "Cabang Pembina",
                  name: "BPC Kab. Bandung / Kota Bandung",
                  desc: "Induk pembina operasional HIPMI-PT.",
                },
                {
                  level: "Badan Otonom",
                  name: "HIPMI-PT Universitas Telkom",
                  desc: "Bermitra dengan Ditmawa Telkom University.",
                  highlight: true,
                },
              ].map((org) => (
                <div
                  key={org.name}
                  className={`p-4 rounded-2xl border ${
                    org.highlight
                      ? "bg-brand-darkWine text-white border-[#E8B577]/50"
                      : "bg-surface-ivory text-wine-950 border-gold-300/60"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        org.highlight ? "text-[#E8B577]" : "text-gold-700"
                      }`}
                    >
                      {org.level}
                    </span>
                    <Building className="w-3.5 h-3.5 opacity-70" />
                  </div>
                  <p className="font-serif font-bold text-sm">{org.name}</p>
                  <p
                    className={`text-[11px] mt-1 ${
                      org.highlight ? "text-white/80" : "text-neutral-dark"
                    }`}
                  >
                    {org.desc}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-wine-950/10">
              <span className="text-xs text-neutral-dark">
                Lihat struktur kepengurusan Kabinet ARTHAKARSA
              </span>
              <Link
                href="/organisasi/kabinet"
                className="min-h-[40px] px-4 py-2 rounded-full bg-surface-ivory hover:bg-gold-50 border border-gold-300 text-xs font-semibold text-brand-burgundy inline-flex items-center gap-1.5"
              >
                <span>Struktur Kabinet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </motion.section>

        {/* ========================================================
            6. CTA PENUTUP
           ======================================================== */}
        <motion.section
          {...sectionReveal}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="rounded-xl sm:rounded-3xl bg-gradient-to-r from-[#19060B] via-brand-darkWine to-brand-burgundy text-white p-5 sm:p-12 shadow-2xl border border-[#E8B577]/35 text-center space-y-4 sm:space-y-5 relative overflow-hidden">
            <h2 className="font-serif text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight max-w-2xl mx-auto">
              Jelajahi Ekosistem{" "}
              <span className="text-[#E8B577] italic">
                HIPMI-PT Universitas Telkom
              </span>
            </h2>
            <p className="font-ui text-xs sm:text-sm text-[#E7DDD5]/90 max-w-xl mx-auto leading-relaxed">
              Temukan karya bisnis mahasiswa, rekam jejak prestasi kader, dan agenda kewirausahaan terbuka di lingkungan Universitas Telkom.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/karya-kader/bisnis"
                className="min-h-[44px] px-6 py-3 rounded-full bg-[#E8B577] hover:bg-[#f0c793] text-[#19060B] font-semibold text-xs sm:text-sm shadow-lg transition-colors inline-flex items-center gap-2"
              >
                <span>Jelajahi Karya Bisnis Kader</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/aktivitas/agenda"
                className="min-h-[44px] px-6 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/25 transition-colors inline-flex items-center gap-2"
              >
                <span>Lihat Agenda Terbuka</span>
                <ArrowRight className="w-4 h-4 text-[#E8B577]" />
              </Link>
            </div>
          </div>
        </motion.section>
      </div>
    </PublicShell>
  );
}
