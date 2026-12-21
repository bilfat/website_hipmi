"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Briefcase,
  Crown,
  DollarSign,
  ExternalLink,
  FileText,
  GraduationCap,
  Network,
  Shield,
  Users,
  X,
} from "lucide-react";
import { useAppData } from "@/lib/client/app-data";
import { InteractiveDiagramCanvas } from "@/components/ui/interactive-diagram-canvas";
import { UserAvatar } from "@/components/ui/user-avatar";
import { ModalPortal } from "@/components/ui/modal-portal";

interface OfficeholderProfile {
  name: string;
  positionTitle: string;
  photoUrl?: string;
  isFullBodyPhoto?: boolean;
  faculty?: string;
  studyProgram?: string;
  userId?: string;
}

interface NodeDetail {
  title: string;
  role: string;
  leader: string;
  code?: string;
  href?: string;
  type: "top management" | "bidang" | "kompartemen" | "anggota";
  holders: OfficeholderProfile[];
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

  useEffect(() => {
    if (!selectedNode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedNode(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedNode]);

  const activeCabId = data.activeCabinetId;
  const activeLeaders = data.leadershipProfiles.filter(
    (p) => !activeCabId || p.cabinet_id === activeCabId
  );
  const activeAssignments = data.cabinetAssignments.filter(
    (a) => a.status === "active" && (!activeCabId || a.cabinet_id === activeCabId)
  );
  const isDeputyTitle = (title?: string | null) =>
    Boolean(title && /\bwakil\b/i.test(title));
  const resolveAssignmentDisplayName = (
    assignment: (typeof activeAssignments)[number]
  ): string => {
    if ("display_name" in assignment && assignment.display_name) {
      return assignment.display_name;
    }
    if ("user_id" in assignment && assignment.user_id) {
      return store.users.find((u) => u.id === assignment.user_id)?.name || "";
    }
    return "";
  };

  const resolveAssignmentName = (role: string, opts?: { deputy?: boolean }) => {
    const assignment = activeAssignments.find((a) => {
      if (a.base_role !== role) return false;
      if (opts?.deputy === true) return isDeputyTitle(a.position_title);
      if (opts?.deputy === false) return !isDeputyTitle(a.position_title);
      return true;
    });
    if (!assignment) return null;
    return resolveAssignmentDisplayName(assignment) || null;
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
  const bendumName = resolveAssignmentName("bendum", { deputy: false }) || "Belum Ditunjuk";
  const wakabendumName = resolveAssignmentName("bendum", { deputy: true }) || "Belum Ditunjuk";
  const sekumName = resolveAssignmentName("sekum", { deputy: false }) || "Belum Ditunjuk";
  const wakasekumName = resolveAssignmentName("sekum", { deputy: true }) || "Belum Ditunjuk";

  // Enrich Bidang & Compartment with store data when available (handles name/alias/code matches)
  const activeFields = store.fields.filter(
    (f) => !activeCabId || f.cabinet_id === activeCabId
  );
  const activeCompartments = store.compartments.filter(
    (c) => !activeCabId || c.cabinet_id === activeCabId
  );

  const normalizeName = (val: string) =>
    val
      .toLowerCase()
      .replace(/^(bidang\s+\d+:?\s*|kompartemen\s+)/i, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const COMP_ALIASES: Record<string, string[]> = {
    psdm: ["psdm", "pengembangan sumber daya", "kaderisasi"],
    adkeska: ["adkeska", "advokasi", "kesejahteraan kader"],
    medkom: ["media komunikasi", "medkom", "media publikasi"],
    medkraf: ["media kreatif", "medkraf"],
    relation: ["relation", "hubungan kelembagaan"],
    pengmas: ["pengabdian masyarakat", "pengmas"],
    partnership: ["partnership", "kemitraan"],
    "pengembangan-bisnis": ["pengembangan bisnis", "inkubasi bisnis"],
    kompetisi: ["kompetisi"],
    bumh: ["bumh", "badan usaha", "akselerasi usaha"],
  };

  const BIDANG_ALIASES: Record<string, string[]> = {
    "B-01": ["okk", "organisasi", "kaderisasi"],
    "B-02": ["medkominfo", "media komunikasi", "media"],
    "B-03": ["eksternal", "hubungan eksternal"],
    "B-04": ["ekonomi kreatif", "ekraf"],
  };

  const collectLeaderLabel = (
    role: "kabid" | "kakom",
    unitId: string | undefined,
    fallbackName: string | undefined
  ) => {
    const names = Array.from(
      new Set(
        [
          ...(unitId
            ? activeAssignments
                .filter((a) =>
                  role === "kabid"
                    ? a.base_role === "kabid" && a.field_id === unitId
                    : a.base_role === "kakom" && a.compartment_id === unitId
                )
                .map(resolveAssignmentDisplayName)
            : []),
          fallbackName || "",
        ]
          .map((n) => n.trim())
          .filter(Boolean)
      )
    );
    return names.length > 0 ? names.join(" & ") : "Belum Ditunjuk";
  };

  const isLeaderAssigned = (name: string) =>
    name.trim().length > 0 && name !== "Belum Ditunjuk";

  const normalizeMatchName = (val?: string | null) =>
    (val || "").trim().toLowerCase().replace(/\s+/g, " ");

  const assignmentToProfile = (
    assignment: (typeof activeAssignments)[number],
    fallbackTitle: string
  ): OfficeholderProfile | null => {
    const name = resolveAssignmentDisplayName(assignment).trim();
    if (!name) return null;

    const linkedUser =
      "user_id" in assignment && assignment.user_id
        ? store.users.find((u) => u.id === assignment.user_id)
        : store.users.find(
            (u) => normalizeMatchName(u.name) === normalizeMatchName(name)
          );

    const avatarUrl =
      ("avatar_url" in assignment && assignment.avatar_url) ||
      linkedUser?.avatar_url ||
      undefined;
    const faculty =
      ("faculty_name" in assignment && assignment.faculty_name) ||
      store.faculties.find((f) => f.id === linkedUser?.faculty_id)?.name ||
      undefined;
    const studyProgram =
      ("study_program_name" in assignment && assignment.study_program_name) ||
      linkedUser?.study_program ||
      undefined;

    return {
      name,
      positionTitle: assignment.position_title || fallbackTitle,
      photoUrl: avatarUrl || undefined,
      faculty: faculty && faculty !== "-" ? faculty : undefined,
      studyProgram:
        studyProgram && studyProgram !== "-" ? studyProgram : undefined,
      userId:
        ("user_id" in assignment && assignment.user_id) || linkedUser?.id,
    };
  };

  const resolveSingleRoleHolders = (
    role: string,
    fallbackTitle: string,
    opts?: { deputy?: boolean }
  ): OfficeholderProfile[] => {
    if (role === "ketum" || role === "waketum") {
      const lp = activeLeaders.find((p) => p.leader_role === role);
      const linkedAsg = activeAssignments.find((a) => a.base_role === role);
      if (lp) {
        const asgProfile = linkedAsg
          ? assignmentToProfile(linkedAsg, fallbackTitle)
          : null;
        return [
          {
            name: lp.display_name,
            positionTitle:
              lp.role_title && !/presidium/i.test(lp.role_title)
                ? lp.role_title
                : fallbackTitle,
            photoUrl: lp.photo_url || asgProfile?.photoUrl,
            isFullBodyPhoto: lp.is_full_body_photo,
            faculty: lp.faculty_name || asgProfile?.faculty,
            studyProgram: lp.study_program_name || asgProfile?.studyProgram,
            userId: asgProfile?.userId,
          },
        ];
      }
    }

    const matches = activeAssignments.filter((a) => {
      if (a.base_role !== role) return false;
      if (opts?.deputy === true) return isDeputyTitle(a.position_title);
      if (opts?.deputy === false) return !isDeputyTitle(a.position_title);
      return true;
    });

    return matches
      .map((a) => assignmentToProfile(a, fallbackTitle))
      .filter((p): p is OfficeholderProfile => Boolean(p));
  };

  const resolveUnitHolders = (
    role: "kabid" | "kakom" | "staff",
    unitId: string | undefined,
    fallbackTitle: string,
    fallbackLeaderName?: string
  ): OfficeholderProfile[] => {
    const matches = unitId
      ? activeAssignments.filter((a) =>
          role === "kabid"
            ? a.base_role === "kabid" && a.field_id === unitId
            : a.base_role === role && a.compartment_id === unitId
        )
      : [];

    const profiles = matches
      .map((a) => assignmentToProfile(a, fallbackTitle))
      .filter((p): p is OfficeholderProfile => Boolean(p));

    if (
      profiles.length === 0 &&
      role !== "staff" &&
      fallbackLeaderName &&
      isLeaderAssigned(fallbackLeaderName)
    ) {
      const matchedUser = store.users.find(
        (u) => normalizeMatchName(u.name) === normalizeMatchName(fallbackLeaderName)
      );
      profiles.push({
        name: fallbackLeaderName,
        positionTitle: fallbackTitle,
        photoUrl: matchedUser?.avatar_url || undefined,
        faculty: store.faculties.find((f) => f.id === matchedUser?.faculty_id)
          ?.name,
        studyProgram: matchedUser?.study_program || undefined,
        userId: matchedUser?.id,
      });
    }

    return profiles;
  };

  const getBusinessesForHolder = (holder: OfficeholderProfile) => {
    const targetName = normalizeMatchName(holder.name);
    return store.businesses.filter((b) => {
      if (b.publication_status !== "published") return false;
      if (holder.userId && b.owner_user_id && b.owner_user_id === holder.userId) {
        return true;
      }
      return Boolean(targetName && normalizeMatchName(b.owner_name) === targetName);
    });
  };

  const renderLeaderHighlight = (
    name: string,
    variant: "dark" | "light" | "compact" = "light"
  ) => {
    const assigned = isLeaderAssigned(name);
    if (variant === "dark") {
      return (
        <div
          className={`mt-1.5 inline-flex items-center justify-center gap-1.5 px-2.5 py-0.5 rounded-full max-w-full border ${
            assigned
              ? "bg-brand-antique-gold/20 border-brand-antique-gold/55 text-gold-100 font-semibold"
              : "bg-white/10 border-white/20 text-white/75 italic"
          } text-[11px] font-ui`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              assigned ? "bg-brand-antique-gold" : "bg-white/40"
            }`}
          />
          <span className="truncate">{name}</span>
        </div>
      );
    }

    if (variant === "compact") {
      return (
        <span
          className={`mt-0.5 inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full max-w-full leading-tight font-ui text-[11px] ${
            assigned
              ? "bg-surface-blush-mist border border-brand-burgundy/30 text-brand-burgundy font-semibold shadow-sm"
              : "bg-surface-soft-neutral border border-dashed border-neutral-border text-neutral-muted font-normal italic"
          }`}
        >
          {assigned && (
            <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0" />
          )}
          <span className="line-clamp-2">{name}</span>
        </span>
      );
    }

    return (
      <div
        className={`mt-1.5 inline-flex items-center justify-center gap-1.5 px-2.5 py-0.5 rounded-full max-w-full font-ui text-[11px] ${
          assigned
            ? "bg-surface-blush-mist border border-brand-burgundy/30 text-brand-burgundy font-semibold shadow-sm"
            : "bg-surface-soft-neutral border border-dashed border-neutral-border text-neutral-muted font-normal italic"
        }`}
      >
        {assigned && (
          <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0" />
        )}
        <span className="truncate">{name}</span>
      </div>
    );
  };

  const enrichedBidang = ORG_BIDANG.map((b) => {
    const bKeywords = BIDANG_ALIASES[b.code] || [normalizeName(b.shortLabel)];
    const storeField =
      activeFields.find((f) => bKeywords.some((kw) => normalizeName(f.name).includes(kw))) ||
      activeFields.find((f) => f.code === b.code);

    const fieldComps = storeField
      ? activeCompartments.filter((c) => c.field_id === storeField.id)
      : activeCompartments;
    const claimedCompIds = new Set<string>();

    const enrichedComps = b.compartments.map((comp, idx) => {
      const targetNorm = normalizeName(comp.name);
      const aliases = COMP_ALIASES[comp.id] || [targetNorm];

      const findMatch = (pool: typeof activeCompartments) =>
        pool.find((c) => !claimedCompIds.has(c.id) && normalizeName(c.name) === targetNorm) ||
        pool.find(
          (c) =>
            !claimedCompIds.has(c.id) &&
            aliases.some((alias) => normalizeName(c.name).includes(alias))
        );

      let storeComp = findMatch(fieldComps) || findMatch(activeCompartments);
      if (
        !storeComp &&
        fieldComps.length === b.compartments.length &&
        fieldComps[idx] &&
        !claimedCompIds.has(fieldComps[idx].id)
      ) {
        storeComp = fieldComps[idx];
      }
      if (storeComp) claimedCompIds.add(storeComp.id);

      return {
        ...comp,
        storeId: storeComp?.id,
        leader: collectLeaderLabel("kakom", storeComp?.id, storeComp?.leader_name),
        description: storeComp?.description || comp.description,
      };
    });

    return {
      ...b,
      storeId: storeField?.id,
      leader: collectLeaderLabel("kabid", storeField?.id, storeField?.leader_name),
      description: storeField?.description || b.description,
      compartments: enrichedComps,
    };
  });

  const visibleBidang =
    activeFilter === "all"
      ? enrichedBidang
      : enrichedBidang.filter((b) => b.code === activeFilter);

  return (
    <section className="relative w-full py-10 sm:py-14 overflow-hidden">
      {/* Background surface */}
      <div className="absolute inset-0 bg-gradient-to-b from-surface-white via-surface-warm-white to-surface-blush-mist rounded-xl sm:rounded-2xl border border-neutral-border shadow-card pointer-events-none" />

      <div className="relative z-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
        {/* Header & Filter */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-neutral-border pb-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-100/90 text-brand-burgundy text-[11px] font-ui font-semibold uppercase tracking-wider border border-gold-300 shadow-sm">
              <Network className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
              <span>Struktur Organisasi Resmi</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-wine-950 tracking-tight">
              Bagan Struktur Kabinet
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark max-w-2xl leading-relaxed">
              Garis komando dari Ketua Umum, Wakil Ketua Umum, Sekretaris
              Jenderal, Bendahara &amp; Sekretaris Umum, hingga 4 Bidang dan 10
              Kompartemen pelaksana.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-[11px] font-ui">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-blush-mist border border-brand-burgundy/30 text-brand-burgundy font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy" />
                <span>Nama Pejabat Sudah Ditunjuk</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-soft-neutral border border-dashed border-neutral-border text-neutral-muted italic">
                <span>Belum Ditunjuk (Kosong)</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-ui font-semibold transition-all cursor-pointer ${
                activeFilter === "all"
                  ? "bg-brand-burgundy text-white shadow-sm"
                  : "bg-surface-white text-wine-950 hover:bg-gold-50 border border-neutral-border"
              }`}
            >
              Semua Bidang
            </button>
            {enrichedBidang.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => setActiveFilter(b.code)}
                className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-ui font-semibold transition-all cursor-pointer ${
                  activeFilter === b.code
                    ? "bg-brand-burgundy text-white shadow-sm"
                    : "bg-surface-white text-neutral-dark hover:bg-gold-50 border border-neutral-border"
                }`}
              >
                {b.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Canvas view is rendered on all viewports (mobile, tablet & desktop) */}

        {/* ========================================================
            INTERACTIVE PAN & ZOOM HIERARCHICAL CANVAS (All viewports)
           ======================================================== */}
        <InteractiveDiagramCanvas
          contentWidth={1120}
          contentHeight={820}
          viewportClassName="h-[340px] sm:h-[480px] lg:h-[820px]"
          resetKey={activeFilter}
          hintText="Cubit layar atau klik + − untuk zoom • Geser kanvas • Ketuk node untuk detail"
        >
          <div className="w-[1120px] p-5 flex flex-col items-center">
            {/* TIER 1: Ketua Umum -> Wakil Ketua Umum -> Sekretaris Jenderal */}
            <div className="flex flex-col items-center">
              {/* Ketua Umum */}
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Ketua Umum",
                    role: "Mandataris Utama",
                    leader: ketumName,
                    type: "top management",
                    holders: resolveSingleRoleHolders("ketum", "Ketua Umum"),
                  })
                }
                className="w-60 px-4 py-3 rounded-2xl bg-brand-dark-wine hover:bg-brand-burgundy text-white border border-brand-antique-gold/70 shadow-card transition-colors text-center cursor-pointer"
              >
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-ui font-bold uppercase tracking-wider text-brand-antique-gold mb-0.5">
                  <Crown className="w-3 h-3" />
                  <span>Mandataris</span>
                </div>
                <div className="font-display font-bold text-sm">Ketua Umum</div>
                {renderLeaderHighlight(ketumName, "dark")}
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
                    type: "top management",
                    holders: resolveSingleRoleHolders("waketum", "Wakil Ketua Umum"),
                  })
                }
                className="w-60 px-4 py-2.5 rounded-2xl bg-brand-burgundy hover:bg-brand-dark-wine text-white border border-brand-antique-gold/60 shadow-card transition-colors text-center cursor-pointer"
              >
                <div className="font-display font-bold text-sm">
                  Wakil Ketua Umum
                </div>
                {renderLeaderHighlight(waketumName, "dark")}
              </button>

              {/* Stem */}
              <div className="w-0.5 h-5 bg-brand-burgundy/50" />

              {/* Sekretaris Jenderal */}
              <button
                type="button"
                onClick={() =>
                  setSelectedNode({
                    title: "Sekretaris Jenderal",
                    role: "Sekretaris Jenderal",
                    leader: sekjenName,
                    type: "top management",
                    holders: resolveSingleRoleHolders("sekjen", "Sekretaris Jenderal"),
                  })
                }
                className={`w-60 px-4 py-2.5 rounded-2xl text-wine-950 transition-colors text-center cursor-pointer ${
                  isLeaderAssigned(sekjenName)
                    ? "bg-surface-white hover:bg-surface-ivory border border-brand-burgundy/50 shadow-card"
                    : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border shadow-sm"
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-ui font-bold uppercase tracking-wider text-brand-burgundy mb-0.5">
                  <Shield className="w-3 h-3" />
                  <span>Sekjen</span>
                </div>
                <div className="font-display font-bold text-sm">
                  Sekretaris Jenderal
                </div>
                {renderLeaderHighlight(sekjenName, "light")}
              </button>
            </div>

            {/* TIER 2: Central Trunk + Bendahara Umum (Left) & Sekretaris Umum (Right) */}
            <div className="relative w-full max-w-3xl flex flex-col items-center">
              {/* Vertical drop from Sekretaris Jenderal */}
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
                        type: "top management",
                        holders: resolveSingleRoleHolders("bendum", "Bendahara Umum", {
                          deputy: false,
                        }),
                      })
                    }
                    className={`w-full px-4 py-2.5 rounded-2xl text-center cursor-pointer transition-colors ${
                      isLeaderAssigned(bendumName)
                        ? "bg-surface-white hover:bg-surface-ivory border border-brand-antique-gold/70 shadow-sm"
                        : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[11px] font-ui font-bold text-gold-700 uppercase">
                      <DollarSign className="w-3 h-3" />
                      <span>Keuangan</span>
                    </div>
                    <div className="font-display font-bold text-sm text-wine-950">
                      Bendahara Umum
                    </div>
                    {renderLeaderHighlight(bendumName, "light")}
                  </button>

                  <div className="w-0.5 h-4 bg-brand-burgundy/40" />

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedNode({
                        title: "Wakil Bendahara Umum",
                        role: "Pendamping Kebendaharaan",
                        leader: wakabendumName,
                        type: "top management",
                        holders: resolveSingleRoleHolders(
                          "bendum",
                          "Wakil Bendahara Umum",
                          { deputy: true }
                        ),
                      })
                    }
                    className={`w-full px-3 py-2.5 rounded-xl text-center cursor-pointer transition-colors ${
                      isLeaderAssigned(wakabendumName)
                        ? "bg-surface-warm-ivory hover:bg-gold-50 border border-brand-antique-gold/70 shadow-sm"
                        : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border"
                    }`}
                  >
                    <div className="font-display font-bold text-xs text-wine-950">
                      Wakil Bendahara Umum
                    </div>
                    {renderLeaderHighlight(wakabendumName, "light")}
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
                        type: "top management",
                        holders: resolveSingleRoleHolders("sekum", "Sekretaris Umum", {
                          deputy: false,
                        }),
                      })
                    }
                    className={`w-full px-4 py-2.5 rounded-2xl text-center cursor-pointer transition-colors ${
                      isLeaderAssigned(sekumName)
                        ? "bg-surface-white hover:bg-surface-ivory border border-brand-antique-gold/70 shadow-sm"
                        : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[11px] font-ui font-bold text-gold-700 uppercase">
                      <FileText className="w-3 h-3" />
                      <span>Administrasi</span>
                    </div>
                    <div className="font-display font-bold text-sm text-wine-950">
                      Sekretaris Umum
                    </div>
                    {renderLeaderHighlight(sekumName, "light")}
                  </button>

                  <div className="w-0.5 h-4 bg-brand-burgundy/40" />

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedNode({
                        title: "Wakil Sekretaris Umum",
                        role: "Pendamping Kesekretariatan",
                        leader: wakasekumName,
                        type: "top management",
                        holders: resolveSingleRoleHolders(
                          "sekum",
                          "Wakil Sekretaris Umum",
                          { deputy: true }
                        ),
                      })
                    }
                    className={`w-full px-3 py-2.5 rounded-xl text-center cursor-pointer transition-colors ${
                      isLeaderAssigned(wakasekumName)
                        ? "bg-surface-warm-ivory hover:bg-gold-50 border border-brand-antique-gold/70 shadow-sm"
                        : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border"
                    }`}
                  >
                    <div className="font-display font-bold text-xs text-wine-950">
                      Wakil Sekretaris Umum
                    </div>
                    {renderLeaderHighlight(wakasekumName, "light")}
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
                          href: bidang.storeId
                            ? `/organisasi/bidang/${bidang.storeId}`
                            : undefined,
                          type: "bidang",
                          holders: resolveUnitHolders(
                            "kabid",
                            bidang.storeId,
                            bidang.title,
                            bidang.leader
                          ),
                        })
                      }
                      className={`w-full min-h-[86px] px-3 py-3 rounded-2xl shadow-card transition-all flex flex-col items-center justify-center text-center cursor-pointer ${
                        isLeaderAssigned(bidang.leader)
                          ? "bg-surface-white hover:bg-surface-ivory border border-brand-antique-gold/70 hover:border-brand-burgundy"
                          : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border"
                      }`}
                    >
                      <span className="text-[11px] font-ui tabular-nums font-bold text-brand-burgundy mb-0.5">
                        {bidang.code}
                      </span>
                      <div className="font-display font-bold text-xs text-wine-950 leading-snug">
                        {bidang.title}
                      </div>
                      {renderLeaderHighlight(bidang.leader, "light")}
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
                                  leader: comp.leader,
                                  href: comp.storeId
                                    ? `/organisasi/kompartemen/${comp.storeId}`
                                    : undefined,
                                  type: "kompartemen",
                                  holders: resolveUnitHolders(
                                    "kakom",
                                    comp.storeId,
                                    `Ketua Kompartemen ${comp.name}`,
                                    comp.leader
                                  ),
                                })
                              }
                              className={`w-full min-h-[84px] px-1.5 py-2 rounded-xl shadow-sm transition-colors flex flex-col items-center justify-center text-center gap-1 cursor-pointer ${
                                isLeaderAssigned(comp.leader)
                                  ? "bg-surface-warm-ivory hover:bg-gold-50 border border-brand-antique-gold/70 hover:border-brand-burgundy"
                                  : "bg-surface-soft-neutral hover:bg-surface-white border border-dashed border-neutral-border"
                              }`}
                            >
                              <span className="font-display font-bold text-[11px] text-wine-950 leading-tight">
                                Ketua Kompartemen {comp.name}
                              </span>
                              {renderLeaderHighlight(comp.leader, "compact")}
                            </button>

                            <div className="w-0.5 h-4 bg-brand-burgundy/35" />

                            {/* Anggota Kompartemen */}
                            <button
                              type="button"
                              onClick={() => {
                                const staffHolders = resolveUnitHolders(
                                  "staff",
                                  comp.storeId,
                                  `Anggota Kompartemen ${comp.name}`
                                );
                                setSelectedNode({
                                  title: `Anggota Kompartemen ${comp.name}`,
                                  role: "Fungsionaris Kompartemen",
                                  leader:
                                    staffHolders.length > 0
                                      ? `${staffHolders.length} Anggota Terdaftar`
                                      : "Belum Ditunjuk",
                                  href: comp.storeId
                                    ? `/organisasi/kompartemen/${comp.storeId}`
                                    : undefined,
                                  type: "anggota",
                                  holders: staffHolders,
                                });
                              }}
                              className="w-full min-h-[64px] p-2 rounded-xl bg-surface-white hover:bg-surface-ivory border border-neutral-border hover:border-brand-burgundy/50 transition-colors flex flex-col items-center justify-center text-center cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5 text-brand-burgundy/75 mb-0.5" />
                              <span className="font-ui font-medium text-[11px] text-neutral-dark leading-tight">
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
        </InteractiveDiagramCanvas>
      </div>

      {/* Detail Modal when any node is clicked: Pejabat Profile + Photo + Owned Businesses */}
      <ModalPortal isOpen={Boolean(selectedNode)} onClose={() => setSelectedNode(null)}>
      <AnimatePresence>
        {selectedNode && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-wine-950/60"
            onClick={() => setSelectedNode(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="org-node-modal-title"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="bg-surface-white rounded-2xl max-w-lg w-full border border-brand-antique-gold/60 shadow-modal overflow-hidden relative flex flex-col max-h-[90dvh]"
            >
              <div className="p-4 sm:p-6 bg-gradient-to-r from-brand-dark-wine to-brand-burgundy text-white flex items-start justify-between gap-3 shrink-0">
                <div className="space-y-1 min-w-0">
                  <span className="inline-block px-2.5 py-0.5 rounded bg-gold-500/20 text-gold-200 border border-brand-antique-gold/40 text-[11px] font-ui tabular-nums font-bold uppercase tracking-wider">
                    {selectedNode.code || "STRUKTUR KABINET"} •{" "}
                    {selectedNode.type.toUpperCase()}
                  </span>
                  <h3 id="org-node-modal-title" className="font-display text-lg sm:text-2xl font-bold leading-snug">
                    {selectedNode.title}
                  </h3>
                  <p className="text-xs text-gold-200/90 font-ui font-medium">
                    {selectedNode.holders.length > 0 ? (
                      <>
                        {selectedNode.role}:{" "}
                        <span className="font-bold text-white">
                          {selectedNode.leader}
                        </span>
                      </>
                    ) : (
                      <span>Belum ada pejabat yang ditunjuk</span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  aria-label="Tutup"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
                {selectedNode.holders.length === 0 ? (
                  <div className="p-5 rounded-xl sm:rounded-2xl bg-surface-ivory border border-dashed border-neutral-border text-center space-y-1.5">
                    <Users className="w-6 h-6 text-brand-burgundy/60 mx-auto" />
                    <p className="font-display font-bold text-sm text-wine-950">
                      Posisi Belum Ditunjuk
                    </p>
                    <p className="font-ui text-xs text-neutral-muted">
                      Belum ada kader yang ditetapkan pada posisi ini untuk kabinet aktif.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {selectedNode.holders.map((holder, idx) => {
                      const holderBusinesses = getBusinessesForHolder(holder);
                      return (
                        <div
                          key={`${holder.name}-${idx}`}
                          className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-3"
                        >
                          {/* Profile + Photo */}
                          <div className="flex items-center gap-3.5">
                            {holder.photoUrl && holder.isFullBodyPhoto ? (
                              <img
                                src={holder.photoUrl}
                                alt={`Foto profil ${holder.name}`}
                                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover object-top shrink-0 border border-brand-antique-gold/60 bg-surface-white shadow-sm"
                              />
                            ) : (
                              <UserAvatar
                                src={holder.photoUrl}
                                name={holder.name}
                                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-brand-antique-gold/60"
                                textClassName="text-lg sm:text-xl font-display"
                              />
                            )}

                            <div className="min-w-0 flex-1 space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy text-[11px] font-ui font-bold uppercase tracking-wide">
                                {holder.positionTitle}
                              </span>
                              <h4 className="font-display font-bold text-base sm:text-lg text-wine-950 leading-tight">
                                {holder.name}
                              </h4>
                              {(holder.studyProgram || holder.faculty) && (
                                <div className="flex items-start gap-1.5 text-xs text-neutral-dark font-ui pt-0.5">
                                  <GraduationCap className="w-3.5 h-3.5 text-gold-700 shrink-0 mt-0.5" />
                                  <span className="leading-snug">
                                    {[holder.studyProgram, holder.faculty]
                                      .filter(Boolean)
                                      .join(" • ")}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Owned Businesses (if any) */}
                          {holderBusinesses.length > 0 && (
                            <div className="pt-2.5 border-t border-neutral-border space-y-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-ui font-bold uppercase tracking-wider text-brand-burgundy">
                                <Briefcase className="w-3.5 h-3.5 text-gold-700 shrink-0" />
                                <span>Bisnis Kader ({holderBusinesses.length})</span>
                              </div>
                              <div className="space-y-2">
                                {holderBusinesses.map((biz) => {
                                  const bizImgSrc = biz.image_url || "/assets/assets_logo/logo_hipmi.png";
                                  const isBizFallback = bizImgSrc.includes("logo_hipmi.png");
                                  return (
                                    <Link
                                      key={biz.id}
                                      href={`/karya-kader/bisnis/${biz.id}`}
                                      onClick={() => setSelectedNode(null)}
                                      className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-white hover:bg-gold-50/70 border border-neutral-border hover:border-brand-burgundy/40 transition-colors group"
                                    >
                                      <img
                                        src={bizImgSrc}
                                        alt={biz.name}
                                        className={`w-12 h-12 rounded-lg shrink-0 border border-neutral-border ${
                                          isBizFallback
                                            ? "object-contain p-1 bg-surface-warm-white"
                                            : "object-cover bg-surface-ivory"
                                        }`}
                                      />
                                      <div className="min-w-0 flex-1">
                                        <span className="text-[11px] font-ui font-bold uppercase text-brand-burgundy block truncate">
                                          {biz.category}
                                        </span>
                                        <p className="font-display font-bold text-xs sm:text-sm text-wine-950 group-hover:text-brand-burgundy truncate">
                                          {biz.name}
                                        </p>
                                      </div>
                                      <ExternalLink className="w-3.5 h-3.5 text-brand-burgundy shrink-0 opacity-75 group-hover:opacity-100" />
                                    </Link>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-border">
                  <button
                    type="button"
                    onClick={() => setSelectedNode(null)}
                    className="min-h-[44px] px-4 py-2 rounded-full border border-neutral-border text-xs font-ui font-semibold text-neutral-dark hover:bg-surface-soft-neutral transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                  {selectedNode.href ? (
                    <Link
                      href={selectedNode.href}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-ui font-semibold shadow-sm transition-colors"
                    >
                      <span>Buka Halaman Unit</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <span className="text-[11px] text-brand-burgundy font-ui font-semibold">
                      ARTHAKARSA LEADERSHIP
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </ModalPortal>
    </section>
  );
};
