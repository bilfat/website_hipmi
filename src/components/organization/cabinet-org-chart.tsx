"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Crown,
  DollarSign,
  ExternalLink,
  FileText,
  Network,
  Shield,
  Users,
} from "lucide-react";
import { useAppData } from "@/lib/client/app-data";

interface NodeDetail {
  title: string;
  role: string;
  leader: string;
  code?: string;
  description: string;
  href?: string;
  type: "top management" | "bidang" | "kompartemen" | "anggota";
}

interface CompartmentSpec {
  id: string;
  name: string;
  leader?: string;
  description: string;
}

interface BidangSpec {
  code: string;
  shortLabel: string;
  title: string;
  leader: string;
  description: string;
  compartments: CompartmentSpec[];
}

const ORG_BIDANG: BidangSpec[] = [
  {
    code: "B-01",
    shortLabel: "OKK",
    title: "Ketua Bidang Organisasi, Kaderisasi, Keanggotaan",
    leader: "Kepala Bidang OKK",
    description:
      "Mengelola tata kelola organisasi, pengkaderan anggota baru, pengembangan sumber daya manusia, dan advokasi kesejahteraan kader.",
    compartments: [
      {
        id: "psdm",
        name: "PSDM",
        description:
          "Pengembangan Sumber Daya Manusia: kaderisasi, pelatihan kapasitas wirausaha, dan pemetaan potensi anggota.",
      },
      {
        id: "adkeska",
        name: "ADKESKA",
        description:
          "Advokasi & Kesejahteraan Kader: pendampingan aspirasi, kebutuhan, dan keberlangsungan kader di dalam organisasi.",
      },
    ],
  },
  {
    code: "B-02",
    shortLabel: "Medkominfo",
    title: "Ketua Bidang Media Komunikasi & Informasi",
    leader: "Kepala Bidang Medkominfo",
    description:
      "Mengorkestrasi identitas visual, publikasi informasi resmi, konten kreatif, dan strategi komunikasi publik HIPMI-PT Universitas Telkom.",
    compartments: [
      {
        id: "medkom",
        name: "Media Komunikasi",
        description:
          "Pengelolaan kanal komunikasi, rilis pers, copywriting informasi, dan hubungan media digital.",
      },
      {
        id: "medkraf",
        name: "Media Kreatif",
        description:
          "Produksi desain visual, fotografi, videografi, dan aset kreatif Kabinet.",
      },
    ],
  },
  {
    code: "B-03",
    shortLabel: "Eksternal",
    title: "Ketua Bidang Eksternal",
    leader: "Kepala Bidang Eksternal",
    description:
      "Membangun relasi strategis lintas organisasi, pengabdian kepada masyarakat/UMKM, serta kemitraan dan sponsorship.",
    compartments: [
      {
        id: "relation",
        name: "Relation",
        description:
          "Menjaga hubungan antar-lembaga, BPC/BPD HIPMI, organisasi mahasiswa, dan jejaring eksternal kampus.",
      },
      {
        id: "pengmas",
        name: "Pengabdian Masyarakat",
        description:
          "Program sosial kewirausahaan dan pemberdayaan masyarakat serta UMKM sekitar.",
      },
      {
        id: "partnership",
        name: "Partnership",
        description:
          "Pengelolaan kerja sama strategis, media partner, dan sponsorship kegiatan kabinet.",
      },
    ],
  },
  {
    code: "B-04",
    shortLabel: "Ekonomi Kreatif",
    title: "Ketua Bidang Ekonomi Kreatif",
    leader: "Kepala Bidang Ekonomi Kreatif",
    description:
      "Mendorong akselerasi bisnis kader, partisipasi kompetisi kewirausahaan, dan pengelolaan Badan Usaha Milik Himpunan (BUMH).",
    compartments: [
      {
        id: "pengembangan-bisnis",
        name: "Pengembangan Bisnis",
        description:
          "Inkubasi ide usaha, validasi produk, mentoring bisnis, dan peningkatan skala bisnis kader.",
      },
      {
        id: "kompetisi",
        name: "Kompetisi",
        description:
          "Persiapan, kurasi tim, dan pendampingan lomba bisnis maupun hibah kewirausahaan mahasiswa.",
      },
      {
        id: "bumh",
        name: "BUMH",
        description:
          "Badan Usaha Milik Himpunan: unit bisnis internal organisasi untuk kemandirian pendanaan.",
      },
    ],
  },
];

export const CabinetOrgChart: React.FC = () => {
  const { data, store } = useAppData();
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [selectedNode, setSelectedNode] = useState<NodeDetail | null>(null);

  const activeCabId = data.activeCabinetId;
  const activeLeaders = data.leadershipProfiles.filter(
    (p) => !activeCabId || p.cabinet_id === activeCabId
  );
  const activeAssignments = data.cabinetAssignments.filter(
    (a) => a.status === "active" && (!activeCabId || a.cabinet_id === activeCabId)
  );
  const resolveAssignmentName = (role: string) => {
    const assignment = activeAssignments.find((a) => a.base_role === role);
    if (!assignment) return null;
    if ("display_name" in assignment) return assignment.display_name;
    return store.users.find((u) => u.id === assignment.user_id)?.name || null;
  };
  const ketumName =
    activeLeaders.find((p) => p.leader_role === "ketum")?.display_name ||
    resolveAssignmentName("ketum") ||
    "Belum Ditunjuk";
  const waketumName =
    activeLeaders.find((p) => p.leader_role === "waketum")?.display_name ||
    resolveAssignmentName("waketum") ||
    "Belum Ditunjuk";
  const sekjenName = resolveAssignmentName("sekjen") || "Belum Ditunjuk";
  const bendumName = resolveAssignmentName("bendum") || "Belum Ditunjuk";
  const sekumName = resolveAssignmentName("sekum") || "Belum Ditunjuk";

  // Enrich Bidang & Compartment with store data when available
  const enrichedBidang = ORG_BIDANG.map((b) => {
    const storeField = store.fields.find((f) => f.code === b.code);
    return {
      ...b,
      storeId: storeField?.id,
      leader: storeField?.leader_name || b.leader,
      description: storeField?.description || b.description,
    };
  });

  const visibleBidang =
    activeFilter === "all"
      ? enrichedBidang
      : enrichedBidang.filter((b) => b.code === activeFilter);

  return (
    <section className="relative w-full py-10 sm:py-14 select-none overflow-hidden">
      {/* Background surface */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#FFFDFC] via-[#FCF7F4] to-[#FAF2EE] rounded-3xl border border-gold-400/40 shadow-xl pointer-events-none" />

      <div className="relative z-10 px-4 sm:px-8 max-w-7xl mx-auto space-y-8">
        {/* Header & Filter */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-wine-950/10 pb-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-100/90 text-brand-burgundy text-xs font-semibold uppercase tracking-wider border border-gold-300 shadow-sm">
              <Network className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Struktur Organisasi Resmi</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-extrabold text-wine-950 tracking-tight">
              Bagan Struktur Kabinet
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark max-w-2xl leading-relaxed">
              Garis komando dari Ketua Umum, Wakil Ketua Umum, Sekretariat
              Jenderal, Bendahara &amp; Sekretaris Umum, hingga 4 Bidang dan 10
              Kompartemen pelaksana.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                activeFilter === "all"
                  ? "bg-brand-burgundy text-white shadow-md"
                  : "bg-white text-wine-950 hover:bg-gold-50 border border-gold-300"
              }`}
            >
              Semua Bidang
            </button>
            {enrichedBidang.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => setActiveFilter(b.code)}
                className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  activeFilter === b.code
                    ? "bg-brand-burgundy text-white shadow-md"
                    : "bg-white text-neutral-dark hover:bg-gold-50 border border-gold-300"
                }`}
              >
                {b.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* ========================================================
            1. MOBILE / TABLET VERTICAL HIERARCHY (< lg)
           ======================================================== */}
        <div className="block lg:hidden space-y-5">
          {/* Central Spine */}
          <div className="flex flex-col items-center space-y-0">
            <button
              type="button"
              onClick={() =>
                setSelectedNode({
                  title: "Ketua Umum",
                  role: "Mandataris Utama",
                  leader: ketumName,
                  description:
                    "Pemegang otoritas tertinggi kebijakan strategis dan representasi kelembagaan HIPMI-PT Universitas Telkom.",
                  type: "top management",
                })
              }
              className="w-full max-w-sm p-4 rounded-2xl bg-brand-darkWine text-white border border-gold-400 shadow-md text-center"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#E8B577] block">
                Pucuk Pimpinan
              </span>
              <h3 className="font-serif font-bold text-base">Ketua Umum</h3>
              <p className="text-xs text-white/80">{ketumName}</p>
            </button>

            <div className="w-0.5 h-5 bg-brand-burgundy/40" />

            <button
              type="button"
              onClick={() =>
                setSelectedNode({
                  title: "Wakil Ketua Umum",
                  role: "Pengarah Operasional",
                  leader: waketumName,
                  description:
                    "Pengendali operasional harian bidang-bidang dan penyelarasan eksekusi program kerja kabinet.",
                  type: "top management",
                })
              }
              className="w-full max-w-sm p-3.5 rounded-2xl bg-brand-burgundy text-white border border-gold-400/70 shadow-sm text-center"
            >
              <h3 className="font-serif font-bold text-sm">
                Wakil Ketua Umum
              </h3>
              <p className="text-xs text-white/80">{waketumName}</p>
            </button>

            <div className="w-0.5 h-5 bg-brand-burgundy/40" />

            <button
              type="button"
              onClick={() =>
                setSelectedNode({
                  title: "Sekretariat Jenderal",
                  role: "Sekretaris Jenderal",
                  leader: sekjenName,
                  description:
                    "Pengendali tata kelola birokrasi, regulasi internal, kepatuhan AD/ART, dan koordinasi administratif lintas bidang.",
                  type: "top management",
                })
              }
              className="w-full max-w-sm p-3.5 rounded-2xl bg-white border-2 border-brand-burgundy/40 shadow-sm text-center"
            >
              <h3 className="font-serif font-bold text-sm text-wine-950">
                Sekretariat Jenderal
              </h3>
              <p className="text-xs text-brand-burgundy font-medium">
                {sekjenName}
              </p>
            </button>
          </div>

          {/* BPH Branch: Bendahara & Sekretaris */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-4 rounded-2xl bg-white border border-gold-300/80 space-y-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Bendahara Umum",
                    role: "Kebendaharaan",
                    leader: bendumName,
                    description:
                      "Pengendali arus kas organisasi, perumus anggaran kabinet, dan penanggung jawab transparansi keuangan.",
                    type: "top management",
                  })
                }
                className="w-full text-left"
              >
                <span className="text-[10px] font-bold uppercase text-gold-700">
                  Kebendaharaan
                </span>
                <h4 className="font-serif font-bold text-sm text-wine-950">
                  Bendahara Umum
                </h4>
                <p className="text-xs text-neutral-dark">{bendumName}</p>
              </button>
              <div className="pt-2 border-t border-wine-950/10">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedNode({
                      title: "Wakil Bendahara Umum",
                      role: "Pendamping Kebendaharaan",
                      leader: "Wakil Bendahara Umum",
                      description:
                        "Membantu pengelolaan administrasi keuangan, verifikasi bukti transaksi, dan pencairan dana program kerja.",
                      type: "top management",
                    })
                  }
                  className="w-full text-left text-xs font-semibold text-brand-burgundy"
                >
                  ↳ Wakil Bendahara Umum
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-gold-300/80 space-y-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Sekretaris Umum",
                    role: "Kesekretariatan",
                    leader: sekumName,
                    description:
                      "Otoritas manajemen arsip legalitas, penomoran surat resmi, notulensi pleno, dan koordinasi Ditmawa.",
                    type: "top management",
                  })
                }
                className="w-full text-left"
              >
                <span className="text-[10px] font-bold uppercase text-gold-700">
                  Kesekretariatan
                </span>
                <h4 className="font-serif font-bold text-sm text-wine-950">
                  Sekretaris Umum
                </h4>
                <p className="text-xs text-neutral-dark">{sekumName}</p>
              </button>
              <div className="pt-2 border-t border-wine-950/10">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedNode({
                      title: "Wakil Sekretaris Umum",
                      role: "Pendamping Kesekretariatan",
                      leader: "Wakil Sekretaris Umum",
                      description:
                        "Membantu pencatatan agenda rapat, pengelolaan database surat menyurat, dan pengarsipan dokumen kabinet.",
                      type: "top management",
                    })
                  }
                  className="w-full text-left text-xs font-semibold text-brand-burgundy"
                >
                  ↳ Wakil Sekretaris Umum
                </button>
              </div>
            </div>
          </div>

          {/* 4 Bidang & 10 Kompartemen */}
          <div className="space-y-3">
            {visibleBidang.map((bidang) => (
              <div
                key={bidang.code}
                className="rounded-2xl bg-white border border-gold-300/80 overflow-hidden shadow-sm"
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedNode({
                      title: bidang.title,
                      role: "Kepala Bidang",
                      leader: bidang.leader,
                      code: bidang.code,
                      description: bidang.description,
                      href: bidang.storeId
                        ? `/organisasi/bidang/${bidang.storeId}`
                        : undefined,
                      type: "bidang",
                    })
                  }
                  className="w-full text-left p-4 bg-[#FDF7F2] border-b border-wine-950/10"
                >
                  <span className="text-[10px] font-mono font-bold text-brand-burgundy">
                    {bidang.code}
                  </span>
                  <h4 className="font-serif font-bold text-sm text-wine-950">
                    {bidang.title}
                  </h4>
                  <p className="text-xs text-neutral-dark mt-0.5">
                    {bidang.leader}
                  </p>
                </button>

                <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {bidang.compartments.map((comp) => (
                    <div
                      key={comp.id}
                      className="p-3 rounded-xl bg-surface-ivory border border-gold-300/50 space-y-1.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedNode({
                            title: `Ketua Kompartemen ${comp.name}`,
                            role: "Kepala Kompartemen",
                            leader: `Ketua Kompartemen ${comp.name}`,
                            description: comp.description,
                            type: "kompartemen",
                          })
                        }
                        className="w-full text-left font-serif font-bold text-xs text-wine-950 hover:text-brand-burgundy"
                      >
                        Ketua Kompartemen {comp.name}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedNode({
                            title: `Anggota Kompartemen ${comp.name}`,
                            role: "Fungsionaris / Staff Kompartemen",
                            leader: `Anggota Kompartemen ${comp.name}`,
                            description: `Tim pelaksana operasional pada Kompartemen ${comp.name}.`,
                            type: "anggota",
                          })
                        }
                        className="w-full text-left text-[11px] text-neutral-dark hover:text-brand-burgundy pt-1 border-t border-wine-950/10"
                      >
                        ↓ Anggota Kompartemen {comp.name}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ========================================================
            2. DESKTOP HIERARCHICAL TREE (lg+, Exact Topology)
               (Tanpa Pembina & Badan Kehormatan)
           ======================================================== */}
        <div className="hidden lg:block overflow-x-auto pb-4 pt-2">
          <div className="min-w-[1040px] flex flex-col items-center">
            {/* TIER 1: Ketua Umum -> Wakil Ketua Umum -> Sekretariat Jenderal */}
            <div className="flex flex-col items-center">
              {/* Ketua Umum */}
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Ketua Umum",
                    role: "Mandataris Utama",
                    leader: ketumName,
                    description:
                      "Pemegang otoritas tertinggi kebijakan strategis dan representasi kelembagaan HIPMI-PT Universitas Telkom.",
                    type: "top management",
                  })
                }
                className="w-60 px-4 py-3 rounded-2xl bg-brand-darkWine hover:bg-brand-burgundy text-white border-2 border-gold-400 shadow-lg transition-colors text-center cursor-pointer"
              >
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#E8B577] mb-0.5">
                  <Crown className="w-3 h-3" />
                  <span>Mandataris</span>
                </div>
                <div className="font-serif font-bold text-sm">Ketua Umum</div>
                <div className="text-[11px] text-white/80">
                  {ketumName}
                </div>
              </button>

              {/* Stem */}
              <div className="w-0.5 h-5 bg-brand-burgundy/50" />

              {/* Wakil Ketua Umum */}
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Wakil Ketua Umum",
                    role: "Pengarah Operasional",
                    leader: waketumName,
                    description:
                      "Pengendali operasional harian bidang-bidang dan penyelarasan eksekusi program kerja kabinet.",
                    type: "top management",
                  })
                }
                className="w-60 px-4 py-2.5 rounded-2xl bg-brand-burgundy hover:bg-brand-darkWine text-white border border-gold-400/70 shadow-md transition-colors text-center cursor-pointer"
              >
                <div className="font-serif font-bold text-sm">
                  Wakil Ketua Umum
                </div>
                <div className="text-[11px] text-white/80">
                  {waketumName}
                </div>
              </button>

              {/* Stem */}
              <div className="w-0.5 h-5 bg-brand-burgundy/50" />

              {/* Sekretariat Jenderal */}
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Sekretariat Jenderal",
                    role: "Sekretaris Jenderal",
                    leader: sekjenName,
                    description:
                      "Pengendali tata kelola birokrasi, regulasi internal, kepatuhan AD/ART, dan koordinasi administratif lintas bidang.",
                    type: "top management",
                  })
                }
                className="w-60 px-4 py-2.5 rounded-2xl bg-white hover:bg-surface-ivory text-wine-950 border-2 border-brand-burgundy/50 shadow-md transition-colors text-center cursor-pointer"
              >
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-burgundy mb-0.5">
                  <Shield className="w-3 h-3" />
                  <span>Kesekjenan</span>
                </div>
                <div className="font-serif font-bold text-sm">
                  Sekretariat Jenderal
                </div>
                <div className="text-[11px] text-neutral-dark">
                  {sekjenName}
                </div>
              </button>
            </div>

            {/* TIER 2: Central Trunk + Bendahara Umum (Left) & Sekretaris Umum (Right) */}
            <div className="relative w-full max-w-3xl flex flex-col items-center">
              {/* Vertical drop from Sekretariat Jenderal */}
              <div className="w-0.5 h-7 bg-brand-burgundy/50" />

              {/* Horizontal T-bar to Left (Bendum) and Right (Sekum) + Center vertical trunk continuing down */}
              <div className="relative w-[68%] flex justify-between items-start">
                {/* Horizontal connector bar */}
                <div className="absolute top-0 left-[120px] right-[120px] h-0.5 bg-brand-burgundy/50" />
                {/* Center continuous vertical trunk down to Bidang row */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0.5 h-full bg-brand-burgundy/50" />

                {/* Left Column: Bendahara Umum -> Wakil Bendahara Umum */}
                <div className="w-60 flex flex-col items-center relative z-10">
                  <div className="w-0.5 h-5 bg-brand-burgundy/50" />
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedNode({
                        title: "Bendahara Umum",
                        role: "Kebendaharaan",
                        leader: bendumName,
                        description:
                          "Pengendali arus kas organisasi, perumus anggaran kabinet, dan penanggung jawab transparansi keuangan.",
                        type: "top management",
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-2xl bg-white hover:bg-surface-ivory border border-gold-400/70 shadow-sm text-center cursor-pointer"
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-gold-700 uppercase">
                      <DollarSign className="w-3 h-3" />
                      <span>Keuangan</span>
                    </div>
                    <div className="font-serif font-bold text-sm text-wine-950">
                      Bendahara Umum
                    </div>
                    <div className="text-[11px] text-neutral-dark">
                      {bendumName}
                    </div>
                  </button>

                  <div className="w-0.5 h-4 bg-brand-burgundy/40" />

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedNode({
                        title: "Wakil Bendahara Umum",
                        role: "Pendamping Kebendaharaan",
                        leader: "Wakil Bendahara Umum",
                        description:
                          "Membantu pengelolaan administrasi keuangan, verifikasi bukti transaksi, dan pencairan dana program kerja.",
                        type: "top management",
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FDF7F2] hover:bg-gold-50 border border-gold-300 text-center cursor-pointer"
                  >
                    <div className="font-serif font-bold text-xs text-wine-950">
                      Wakil Bendahara Umum
                    </div>
                  </button>
                </div>

                {/* Right Column: Sekretaris Umum -> Wakil Sekretaris Umum */}
                <div className="w-60 flex flex-col items-center relative z-10">
                  <div className="w-0.5 h-5 bg-brand-burgundy/50" />
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedNode({
                        title: "Sekretaris Umum",
                        role: "Kesekretariatan",
                        leader: sekumName,
                        description:
                          "Otoritas manajemen arsip legalitas, penomoran surat resmi, notulensi pleno, dan koordinasi Ditmawa.",
                        type: "top management",
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-2xl bg-white hover:bg-surface-ivory border border-gold-400/70 shadow-sm text-center cursor-pointer"
                  >
                    <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-gold-700 uppercase">
                      <FileText className="w-3 h-3" />
                      <span>Administrasi</span>
                    </div>
                    <div className="font-serif font-bold text-sm text-wine-950">
                      Sekretaris Umum
                    </div>
                    <div className="text-[11px] text-neutral-dark">
                      {sekumName}
                    </div>
                  </button>

                  <div className="w-0.5 h-4 bg-brand-burgundy/40" />

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedNode({
                        title: "Wakil Sekretaris Umum",
                        role: "Pendamping Kesekretariatan",
                        leader: "Wakil Sekretaris Umum",
                        description:
                          "Membantu pencatatan agenda rapat, pengelolaan database surat menyurat, dan pengarsipan dokumen kabinet.",
                        type: "top management",
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FDF7F2] hover:bg-gold-50 border border-gold-300 text-center cursor-pointer"
                  >
                    <div className="font-serif font-bold text-xs text-wine-950">
                      Wakil Sekretaris Umum
                    </div>
                  </button>
                </div>
              </div>

              {/* Continue central trunk down */}
              <div className="w-0.5 h-8 bg-brand-burgundy/50" />
            </div>

            {/* TIER 3 & 4: 4 Bidang -> 10 Kompartemen -> Anggota Kompartemen */}
            <div className="w-full relative">
              {/* Top horizontal bus line connecting the 4 Bidang */}
              {visibleBidang.length > 1 && (
                <div className="absolute top-0 left-[12.5%] right-[12.5%] h-0.5 bg-brand-burgundy/50" />
              )}

              <div
                className={`grid gap-4 w-full ${
                  visibleBidang.length === 1
                    ? "grid-cols-1 max-w-md mx-auto"
                    : "grid-cols-4"
                }`}
              >
                {visibleBidang.map((bidang) => (
                  <div
                    key={bidang.code}
                    className="flex flex-col items-center"
                  >
                    {/* Vertical stem down into Bidang box */}
                    <div className="w-0.5 h-6 bg-brand-burgundy/50" />

                    {/* Bidang Box */}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedNode({
                          title: bidang.title,
                          role: "Kepala Bidang",
                          leader: bidang.leader,
                          code: bidang.code,
                          description: bidang.description,
                          href: bidang.storeId
                            ? `/organisasi/bidang/${bidang.storeId}`
                            : undefined,
                          type: "bidang",
                        })
                      }
                      className="w-full min-h-[86px] px-3 py-3 rounded-2xl bg-white hover:bg-surface-ivory border-2 border-gold-400/70 hover:border-brand-burgundy shadow-md transition-all flex flex-col items-center justify-center text-center cursor-pointer"
                    >
                      <span className="text-[10px] font-mono font-bold text-brand-burgundy mb-0.5">
                        {bidang.code}
                      </span>
                      <div className="font-serif font-bold text-xs text-wine-950 leading-snug">
                        {bidang.title}
                      </div>
                      <div className="text-[10px] text-neutral-dark mt-1 truncate max-w-full">
                        {bidang.leader}
                      </div>
                    </button>

                    {/* Stem down from Bidang to Kompartemen bus */}
                    <div className="w-0.5 h-5 bg-brand-burgundy/40" />

                    {/* Kompartemen Row under this Bidang */}
                    <div className="w-full relative">
                      {/* Horizontal bar connecting compartments */}
                      {bidang.compartments.length > 1 && (
                        <div
                          className="absolute top-0 h-0.5 bg-brand-burgundy/40"
                          style={{
                            left:
                              bidang.compartments.length === 2
                                ? "25%"
                                : "16.66%",
                            right:
                              bidang.compartments.length === 2
                                ? "25%"
                                : "16.66%",
                          }}
                        />
                      )}

                      <div
                        className={`grid gap-2 w-full ${
                          bidang.compartments.length === 2
                            ? "grid-cols-2"
                            : "grid-cols-3"
                        }`}
                      >
                        {bidang.compartments.map((comp) => (
                          <div
                            key={comp.id}
                            className="flex flex-col items-center"
                          >
                            <div className="w-0.5 h-4 bg-brand-burgundy/40" />

                            {/* Ketua Kompartemen */}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedNode({
                                  title: `Ketua Kompartemen ${comp.name}`,
                                  role: "Kepala Kompartemen",
                                  leader: `Ketua Kompartemen ${comp.name}`,
                                  description: comp.description,
                                  type: "kompartemen",
                                })
                              }
                              className="w-full min-h-[72px] p-2 rounded-xl bg-[#FDF7F2] hover:bg-gold-50 border border-gold-300 hover:border-brand-burgundy shadow-xs transition-colors flex items-center justify-center text-center cursor-pointer"
                            >
                              <span className="font-serif font-bold text-[10px] text-wine-950 leading-tight">
                                Ketua Kompartemen {comp.name}
                              </span>
                            </button>

                            <div className="w-0.5 h-4 bg-brand-burgundy/35" />

                            {/* Anggota Kompartemen */}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedNode({
                                  title: `Anggota Kompartemen ${comp.name}`,
                                  role: "Fungsionaris / Staff Kompartemen",
                                  leader: `Anggota Kompartemen ${comp.name}`,
                                  description: `Tim pelaksana operasional pada Kompartemen ${comp.name}.`,
                                  type: "anggota",
                                })
                              }
                              className="w-full min-h-[64px] p-2 rounded-xl bg-white hover:bg-surface-ivory border border-wine-950/15 hover:border-brand-burgundy/50 transition-colors flex flex-col items-center justify-center text-center cursor-pointer"
                            >
                              <Users className="w-3 h-3 text-brand-burgundy/70 mb-0.5" />
                              <span className="font-ui font-medium text-[10px] text-neutral-dark leading-tight">
                                Anggota Kompartemen {comp.name}
                              </span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Modal when any node is clicked */}
      <AnimatePresence>
        {selectedNode && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wine-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="bg-white rounded-3xl max-w-lg w-full border-2 border-gold-400 shadow-2xl overflow-hidden relative"
            >
              <div className="p-6 bg-gradient-to-r from-brand-darkWine to-brand-burgundy text-white flex items-start justify-between">
                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded bg-gold-500/20 text-gold-200 border border-gold-400/40 text-[10px] font-mono font-bold uppercase tracking-wider">
                    {selectedNode.code || "STRUKTUR KABINET"} •{" "}
                    {selectedNode.type.toUpperCase()}
                  </span>
                  <h3 className="font-serif text-xl sm:text-2xl font-bold">
                    {selectedNode.title}
                  </h3>
                  <p className="text-xs text-gold-200/90 font-ui font-medium">
                    {selectedNode.role}:{" "}
                    <span className="font-bold text-white">
                      {selectedNode.leader}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  aria-label="Tutup detail"
                  className="min-h-[36px] min-w-[36px] rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="p-4 rounded-2xl bg-surface-ivory border border-gold-300/60">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-brand-burgundy font-bold block mb-1">
                    Deskripsi Tugas &amp; Tanggung Jawab
                  </span>
                  <p className="text-xs sm:text-sm text-wine-950 leading-relaxed font-ui">
                    {selectedNode.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedNode(null)}
                    className="px-4 py-2 rounded-full border border-wine-950/20 text-xs font-semibold text-neutral-dark hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                  {selectedNode.href ? (
                    <Link
                      href={selectedNode.href}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow transition-colors"
                    >
                      <span>Buka Halaman Detail</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <span className="text-xs text-brand-burgundy font-mono font-medium">
                      ARTHAKARSA LEADERSHIP
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};
