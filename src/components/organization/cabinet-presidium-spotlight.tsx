"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  Crown,
  ShieldCheck,
  Award,
  Quote,
  GraduationCap,
  Briefcase,
  ChevronRight,
  Mail,
  X,
  ExternalLink
} from "lucide-react";

const InstagramIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

function normalizeInstagramHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("@")) {
    return `https://instagram.com/${trimmed.slice(1).replace(/^\/+/, "")}`;
  }
  if (/^(www\.)?instagram\.com\//i.test(trimmed)) {
    return `https://${trimmed.replace(/^\/+/, "")}`;
  }
  return `https://instagram.com/${trimmed.replace(/^\/+/, "")}`;
}

interface LeadershipSpotlightMember {
  id: string;
  name: string;
  role: string;
  subRole: string;
  tag: string;
  faculty: string;
  program: string;
  photo: string;
  isFullBodyPhoto?: boolean;
  quote: string;
  duties: string[];
  achievements: string[];
  contactEmail: string;
  instagramUrl: string;
}

function sanitizeLeadershipText(
  value: string | null | undefined,
  fallback: string,
): string {
  const cleaned = (value ?? "").trim();
  if (!cleaned || /presidium/i.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

export const CabinetPresidiumSpotlight: React.FC = () => {
  const { data } = useAppData();
  const [selectedLeader, setSelectedLeader] = useState<LeadershipSpotlightMember | null>(null);
  useEffect(() => {
    if (!selectedLeader) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedLeader(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedLeader]);

  const activeCabinet =
    data.cabinets.find((c) => c.id === data.activeCabinetId) ||
    data.cabinets.find((c) => c.status === "active") ||
    data.cabinets[0];

  const leaders = useMemo<LeadershipSpotlightMember[]>(() => {
    const activeCabId = data.activeCabinetId;
    const rows = data.leadershipProfiles.filter(
      (p) => !activeCabId || p.cabinet_id === activeCabId
    );
    const ordered = [...rows].sort((a, b) =>
      a.leader_role === "ketum" ? -1 : b.leader_role === "ketum" ? 1 : 0
    );
    return ordered.map((p) => {
      const defaultRole = p.leader_role === "ketum" ? "Ketua Umum" : "Wakil Ketua Umum";
      const defaultSubRole =
        p.leader_role === "ketum"
          ? "Mandataris Utama Muscab"
          : "Pengarah Operasional Internal & Sinergi Bidang";
      const defaultTag =
        p.leader_role === "ketum" ? "KETUA UMUM" : "WAKIL KETUA UMUM";

      return {
        id: p.id,
        name: p.display_name,
        role: sanitizeLeadershipText(p.role_title, defaultRole),
        subRole: sanitizeLeadershipText(p.sub_role, defaultSubRole),
        tag: sanitizeLeadershipText(p.tag, defaultTag),
        faculty: p.faculty_name,
        program: p.study_program_name,
        photo: p.photo_url || "/assets/assets_logo/logo_ARTHAKARSA.PNG",
        isFullBodyPhoto: p.is_full_body_photo,
        quote: p.quote,
        duties: p.duties,
        achievements: p.achievements,
        contactEmail: p.official_email || "",
        instagramUrl: normalizeInstagramHref(p.instagram_url || p.linkedin_url || ""),
      };
    });
  }, [data.leadershipProfiles, data.activeCabinetId]);

  if (leaders.length === 0) {
    return (
      <section className="relative w-full py-10 sm:py-14 text-center text-xs font-ui text-neutral-dark">
        Profil Ketua Umum &amp; Wakil Ketua Umum kabinet aktif belum dikonfigurasi.
      </section>
    );
  }

  return (
    <section className="relative w-full py-10 sm:py-14">
      {/* Background Subtle Ambience */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-gold-50/20 to-transparent pointer-events-none rounded-2xl" />

      {/* Section Header */}
      <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12 space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface-ivory border border-gold-300 text-brand-burgundy text-xs font-ui font-semibold uppercase tracking-wider shadow-sm">
          <Crown className="w-3.5 h-3.5 text-gold-700" />
          <span>Pimpinan Mandataris Kabinet</span>
        </div>
        <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-wine-950 tracking-tight">
          Ketua Umum &amp; Wakil Ketua Umum
        </h2>
        <p className="font-ui text-xs sm:text-sm text-neutral-dark max-w-xl mx-auto leading-relaxed">
          Dua figur nakhoda kepemimpinan yang memegang komando strategis dan operasional ARTHAKARSA dalam menggerakkan ekosistem wirausaha muda Telkom University.
        </p>
      </div>

      {/* 2 Symmetrical Editorial Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 max-w-6xl mx-auto">
        {leaders.map((leader, idx) => (
          <motion.div
            key={leader.id}
            initial={{ opacity: 0, y: 25 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: idx * 0.15, ease: [0.22, 0.8, 0.3, 1] }}
            className="group relative rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border hover:border-brand-antique-gold/60 shadow-card hover:shadow-card-hover transition-all duration-300 overflow-hidden flex flex-col justify-between"
          >
            {/* Top decorative gradient bar */}
            <div
              className={`h-1.5 w-full bg-gradient-to-r ${
                idx === 0
                  ? "from-brand-dark-wine via-brand-burgundy to-brand-antique-gold"
                  : "from-brand-antique-gold via-brand-burgundy to-brand-dark-wine"
              }`}
            />

            <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
              {/* Top Row: Tag & Faculty */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-border pb-3.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-100/90 text-brand-burgundy font-ui text-[11px] font-bold tracking-wider border border-gold-300 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-burgundy" />
                  {leader.tag}
                </span>
                <span className="text-[11px] font-ui text-neutral-dark font-medium flex items-center gap-1.5 truncate">
                  <GraduationCap className="w-3.5 h-3.5 text-gold-700 shrink-0" />
                  <span className="truncate">{leader.faculty}</span>
                </span>
              </div>

              {/* Middle Row: Real Portrait & Typography */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 sm:gap-6 items-center">
                {/* Leader Portrait Frame */}
                <div className="sm:col-span-5 flex justify-center">
                  <div className="relative w-44 h-52 sm:w-44 sm:h-52 rounded-2xl bg-gradient-to-b from-surface-warm-white via-surface-ivory to-surface-blush-mist border border-neutral-border pt-2 px-2 shadow-inner flex items-end justify-center overflow-hidden group-hover:scale-[1.02] transition-transform duration-300">
                    {/* Subtle Backdrop Ring */}
                    <div className="absolute inset-2 rounded-xl border border-brand-antique-gold/30 pointer-events-none" />

                    {/* Real Photo */}
                    <div className="relative w-full h-full transition-transform duration-500 group-hover:scale-[1.03]">
                      <Image
                        src={leader.photo}
                        alt={`Foto Resmi ${leader.name} - ${leader.role} ARTHAKARSA`}
                        fill
                        sizes="180px"
                        className={
                          leader.photo.includes("logo_ARTHAKARSA") || leader.photo.includes("logo_hipmi")
                            ? "object-contain p-4"
                            : leader.isFullBodyPhoto
                            ? "object-cover object-top scale-[1.12] origin-top"
                            : "object-contain object-bottom"
                        }
                      />
                    </div>

                    {/* Official badge overlay */}
                    <div className="absolute bottom-2 left-2 right-2 py-1 px-2 rounded-lg bg-brand-dark-wine/90 border border-brand-antique-gold/40 text-center">
                      <span className="text-[11px] font-ui tabular-nums font-bold tracking-wider text-gold-200 uppercase">
                        RESMI • {activeCabinet?.period || "PERIODE AKTIF"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Typography and Role */}
                <div className="sm:col-span-7 space-y-2.5 text-center sm:text-left">
                  <div>
                    <span className="text-xs font-ui uppercase tracking-widest text-gold-700 font-bold">
                      {leader.role}
                    </span>
                    <h3 className="font-display text-xl sm:text-2xl font-extrabold text-wine-950 mt-0.5 tracking-tight group-hover:text-brand-burgundy transition-colors">
                      {leader.name}
                    </h3>
                    <p className="font-ui text-xs font-medium text-neutral-dark mt-1">
                      {leader.program}
                    </p>
                  </div>

                  {/* Leader Quote Card */}
                  <div className="relative p-3.5 rounded-2xl bg-surface-ivory border border-neutral-border shadow-sm text-left">
                    <Quote className="w-4 h-4 text-gold-700 absolute top-2.5 right-3 opacity-60" />
                    <p className="font-ui text-xs text-brand-dark-wine italic leading-relaxed pr-4">
                      &ldquo;{leader.quote}&rdquo;
                    </p>
                  </div>
                </div>
              </div>

              {/* Key Duties (Bullet points) */}
              <div className="space-y-2 pt-2 border-t border-neutral-border">
                <span className="text-[11px] font-ui font-bold uppercase tracking-wider text-brand-burgundy flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-brand-burgundy" />
                  Mandat &amp; Tanggung Jawab Inti
                </span>
                <ul className="space-y-1.5">
                  {leader.duties.map((duty, dIdx) => (
                    <li
                      key={dIdx}
                      className="text-xs font-ui text-neutral-dark flex items-start gap-2 leading-relaxed"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-gold-500 mt-1.5 shrink-0" />
                      <span>{duty}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Bottom Action Footer */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-surface-warm-white border-t border-neutral-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {leader.contactEmail && (
                  <a
                    href={`mailto:${leader.contactEmail}`}
                    aria-label={`Kirim Email ke ${leader.name}`}
                    title="Kirim Email"
                    className="min-h-[44px] min-w-[44px] rounded-full bg-surface-white hover:bg-gold-50 border border-neutral-border text-brand-burgundy flex items-center justify-center transition-colors shadow-sm"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                )}
                {leader.instagramUrl && (
                  <a
                    href={leader.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Instagram ${leader.name}`}
                    title="Instagram"
                    className="min-h-[44px] min-w-[44px] rounded-full bg-surface-white hover:bg-gold-50 border border-neutral-border text-brand-burgundy flex items-center justify-center transition-colors shadow-sm"
                  >
                    <InstagramIcon className="w-4 h-4" />
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedLeader(leader)}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine px-4 py-2 rounded-full bg-gold-100/70 hover:bg-gold-200/80 border border-gold-300 transition-colors shadow-sm"
              >
                <span>Lihat Profil Lengkap</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Detail Modal Dialog */}
      <ModalPortal isOpen={Boolean(selectedLeader)} onClose={() => setSelectedLeader(null)}>
      <AnimatePresence>
        {selectedLeader && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-wine-950/60"
            onClick={() => setSelectedLeader(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="leader-modal-title"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.25 }}
              className="bg-surface-white rounded-2xl max-w-xl w-full max-h-[90dvh] flex flex-col border border-brand-antique-gold/60 shadow-modal overflow-hidden relative"
            >
              {/* Header */}
              <div className="p-4 sm:p-6 bg-gradient-to-r from-brand-dark-wine to-brand-burgundy text-white flex items-start justify-between gap-3 relative shrink-0">
                <div className="space-y-1 min-w-0">
                  <span className="inline-block px-2.5 py-0.5 rounded bg-gold-500/20 text-gold-200 border border-brand-antique-gold/40 text-[11px] font-ui font-bold uppercase tracking-wider">
                    {selectedLeader.tag} • KABINET ARTHAKARSA
                  </span>
                  <h3 id="leader-modal-title" className="font-display text-xl sm:text-2xl font-bold">
                    {selectedLeader.name}
                  </h3>
                  <p className="text-xs text-gold-200/90 font-ui font-medium">
                    {selectedLeader.role} • {selectedLeader.subRole}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLeader(null)}
                  aria-label="Tutup"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
                {/* Academic Background */}
                <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-1">
                  <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold">
                    Latar Belakang Akademik
                  </span>
                  <p className="text-sm font-ui font-semibold text-wine-950">
                    {selectedLeader.program}
                  </p>
                  <p className="text-xs font-ui text-neutral-dark">{selectedLeader.faculty} • Telkom University</p>
                </div>

                {/* Visi Kepemimpinan Quote */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold">
                    Visi &amp; Komitmen Kepemimpinan
                  </span>
                  <p className="text-xs font-ui text-wine-950 italic bg-gold-50/70 p-3.5 rounded-xl border border-gold-200 leading-relaxed">
                    &ldquo;{selectedLeader.quote}&rdquo;
                  </p>
                </div>

                {/* Rekam Jejak & Prestasi */}
                <div className="space-y-2">
                  <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-gold-700" />
                    Rekam Jejak &amp; Inisiatif Unggulan
                  </span>
                  <ul className="space-y-2">
                    {selectedLeader.achievements.map((ach, idx) => (
                      <li
                        key={idx}
                        className="text-xs font-ui text-neutral-dark flex items-start gap-2 bg-surface-white p-2.5 rounded-xl border border-neutral-border"
                      >
                        <ShieldCheck className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
                        <span>{ach}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Contact CTA */}
                <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-neutral-border">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {selectedLeader.contactEmail && (
                      <span className="text-xs text-neutral-dark font-ui break-all">
                        {selectedLeader.contactEmail}
                      </span>
                    )}
                    {selectedLeader.instagramUrl && (
                      <a
                        href={selectedLeader.instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-ivory hover:bg-gold-50 border border-neutral-border text-xs font-ui font-semibold text-brand-burgundy transition-colors"
                      >
                        <InstagramIcon className="w-3.5 h-3.5" />
                        <span>Instagram</span>
                      </a>
                    )}
                  </div>
                  {selectedLeader.contactEmail && (
                    <a
                      href={`mailto:${selectedLeader.contactEmail}`}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-ui font-semibold shadow transition-colors shrink-0"
                    >
                      <span>Kirim Pesan Resmi</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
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
