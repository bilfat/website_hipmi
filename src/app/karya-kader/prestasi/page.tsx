"use client";

import { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { PublicShell } from "@/components/layout/public-shell";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAppData } from "@/lib/client/app-data";
import {
  ArrowRight,
  Users,
  Trophy,
  Search,
  X,
  Crown,
  PartyPopper,
  ShieldCheck,
} from "lucide-react";
import { FallingConfetti } from "@/components/karya-kader/falling-confetti";
import { getAchievementVisual } from "@/lib/ui/visuals";

export default function CadreAchievementsPage() {
  const { store } = useAppData();
  const [selectedLevel, setSelectedLevel] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [burstCount, setBurstCount] = useState(0);
  const [selectedAchievement, setSelectedAchievement] = useState<typeof store.achievements[0] | null>(null);

  useEffect(() => {
    if (!selectedAchievement) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedAchievement(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAchievement]);

  const publishedAchievements = useMemo(() => {
    return store.achievements.filter((a) => a.status === "published" || !a.status);
  }, [store.achievements]);

  const filteredAchievements = useMemo(() => {
    return publishedAchievements.filter((ach) => {
      // Level filter
      if (selectedLevel !== "all" && ach.level !== selectedLevel) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = ach.title.toLowerCase().includes(query);
        const matchDesc = ach.description.toLowerCase().includes(query);
        const matchCadres = ach.cadre_names?.some((name) => name.toLowerCase().includes(query));
        const matchCat = ach.category.toLowerCase().includes(query);
        if (!matchTitle && !matchDesc && !matchCadres && !matchCat) return false;
      }

      return true;
    });
  }, [publishedAchievements, selectedLevel, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = publishedAchievements.length;
    const international = publishedAchievements.filter((a) => a.level === "Internasional").length;
    const national = publishedAchievements.filter((a) => a.level === "Nasional").length;
    const regional = publishedAchievements.filter((a) => a.level === "Regional" || a.level === "Universitas").length;
    return { total, international, national, regional };
  }, [publishedAchievements]);

  return (
    <PublicShell>
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 pb-16">
        
        {/* ==================== 1. EDITORIAL HEADER WITH FALLING CONFETTI ==================== */}
        <section className="relative pt-5 sm:pt-8 overflow-hidden rounded-xl sm:rounded-2xl bg-gradient-to-br from-gold-50/70 via-surface-card to-gold-100/40 border border-gold-300/80 p-5 sm:p-8 shadow-card-hover">
          {/* Falling Confetti Animation Layer */}
          <FallingConfetti triggerBurst={burstCount} />

          <div className="relative z-20 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
            <div className="max-w-3xl space-y-2.5 sm:space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-white border border-gold-300 text-brand-burgundy text-[11px] sm:text-xs font-ui font-bold tracking-wide shadow-sm">
                <Crown className="w-4 h-4 text-gold-700 shrink-0" />
                <span>HALL OF FAME • PRESTASI KADER ARTHAKARSA</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950 tracking-tight leading-[1.15]">
                Galeri Prestasi &amp; Penghargaan Kader
              </h1>

              <p className="text-xs sm:text-base text-neutral-dark leading-relaxed font-ui">
                Apresiasi tertinggi atas dedikasi, kemenangan kompetisi rencana bisnis, medali inovasi teknologi, serta kejuaraan wirausaha muda tingkat nasional dan internasional yang diraih mahasiswa HIPMI PT Telkom University.
              </p>
            </div>

            {/* Interactive Celebration CTA & Metrics */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 w-full lg:w-auto">
              <button
                type="button"
                onClick={() => setBurstCount((prev) => prev + 1)}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-gradient-to-r from-gold-500 to-amber-400 hover:from-gold-600 hover:to-amber-500 text-wine-950 font-bold text-xs sm:text-sm shadow-card hover:shadow-card-hover transition-all active:scale-95"
              >
                <PartyPopper className="w-4 h-4" />
                <span>Rayakan Prestasi</span>
              </button>

              <div className="grid grid-cols-3 sm:flex items-center gap-1 sm:gap-2 bg-surface-white p-2 sm:p-2.5 rounded-xl border border-neutral-border shadow-sm">
                <div className="px-2 sm:px-3 py-1 text-center">
                  <span className="block text-sm font-ui tabular-nums font-bold text-brand-burgundy">{stats.total}</span>
                  <span className="text-[11px] leading-tight block text-neutral-dark">Total Juara</span>
                </div>
                <div className="px-1.5 sm:px-3 py-1 text-center border-x border-neutral-border">
                  <span className="block text-sm font-ui tabular-nums font-bold text-gold-700">{stats.international}</span>
                  <span className="text-[11px] leading-tight block text-neutral-dark">Internasional</span>
                </div>
                <div className="px-2 sm:px-3 py-1 text-center">
                  <span className="block text-sm font-ui tabular-nums font-bold text-emerald-800">{stats.national}</span>
                  <span className="text-[11px] leading-tight block text-neutral-dark">Nasional</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. FILTER & SEARCH CONTROL ==================== */}
        <section className="space-y-4 pt-1">
          <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-muted absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama juara, kompetisi, atau inovasi..."
                className="w-full min-h-[44px] pl-11 pr-11 py-2.5 rounded-xl bg-surface-card border border-neutral-border text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-2 focus:ring-brand-burgundy/10 shadow-sm transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-surface-soft-neutral text-neutral-dark"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Counter */}
            <div className="text-xs text-neutral-dark flex items-center justify-between sm:justify-end gap-2">
              <span>
                Menampilkan <strong className="text-wine-950 font-ui tabular-nums">{filteredAchievements.length}</strong> piagam penghargaan
              </span>
              {(selectedLevel !== "all" || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLevel("all");
                    setSearchQuery("");
                  }}
                  className="min-h-[44px] inline-flex items-center text-brand-burgundy hover:text-brand-dark-wine font-semibold underline text-xs ml-2 px-1"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {/* Filter Levels Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-neutral-border pb-4">
            {[
              { id: "all", label: "Semua Tingkat" },
              { id: "Internasional", label: "🌍 Internasional (Gold)" },
              { id: "Nasional", label: "🇮🇩 Nasional" },
              { id: "Regional", label: "📍 Regional / Jabar" },
              { id: "Universitas", label: "🎓 Tingkat Kampus" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={selectedLevel === tab.id}
                onClick={() => setSelectedLevel(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium transition-all ${
                  selectedLevel === tab.id
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "bg-surface-card hover:bg-gold-50 text-neutral-dark border border-neutral-border"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {/* ==================== 3. AWARD PLAQUE CARDS GRID ==================== */}
        {filteredAchievements.length === 0 ? (
          <div className="py-12 sm:py-16 px-5 sm:px-6 text-center rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-gold-50 border border-gold-200 flex items-center justify-center mx-auto text-brand-burgundy">
              <Trophy className="w-8 h-8 opacity-70" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-wine-950">
                Tidak ada data prestasi yang cocok
              </h2>
              <p className="text-xs text-neutral-dark">
                Silakan coba ubah kata kunci pencarian atau ganti filter tingkat kejuaraan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedLevel("all");
                setSearchQuery("");
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
            {filteredAchievements.map((item) => {
              const visual = getAchievementVisual(item.id);

              // Level styling
              const levelStyleMap: Record<string, { badge: string; text: string; border: string }> = {
                Internasional: { badge: "bg-purple-100", text: "text-purple-900", border: "border-purple-300" },
                Nasional: { badge: "bg-amber-100", text: "text-amber-900", border: "border-amber-300" },
                Regional: { badge: "bg-blue-100", text: "text-blue-900", border: "border-blue-300" },
                Universitas: { badge: "bg-emerald-100", text: "text-emerald-900", border: "border-emerald-300" },
              };
              const levelStyle = levelStyleMap[item.level] || {
                badge: "bg-gold-50",
                text: "text-brand-burgundy",
                border: "border-gold-300",
              };

              return (
                <div
                  key={item.id}
                  className="group relative rounded-xl sm:rounded-2xl bg-gradient-to-b from-surface-card via-white to-gold-50/20 border border-gold-300/80 shadow-card hover:shadow-card-hover hover:border-gold-400 transition-all duration-300 overflow-hidden flex flex-col justify-between transform hover:-translate-y-1 min-w-0"
                >
                  {/* Top Golden Sheen Trim */}
                  <div className="h-1 sm:h-1.5 w-full bg-gradient-to-r from-gold-400 via-amber-300 to-gold-500" />

                  {/* AWARD COVER PHOTO */}
                  <button
                    type="button"
                    onClick={() => setSelectedAchievement(item)}
                    className="relative aspect-[4/3] sm:aspect-[16/9] w-full overflow-hidden bg-neutral-900 cursor-pointer text-left block"
                    aria-label={`Buka Piagam ${item.title}`}
                  >
                    <Image
                      src={item.documentation_url || visual.image}
                      alt={item.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                      sizes="(max-width: 1024px) 50vw, 33vw"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-wine-950/85 via-wine-950/20 to-transparent" />

                    {/* Top Level Badge & Year */}
                    <div className="absolute top-2 inset-x-2 sm:top-3 sm:inset-x-3 flex items-center justify-between gap-1 sm:gap-2">
                      <span className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] font-ui font-bold uppercase tracking-wide border truncate min-w-0 ${levelStyle.badge} ${levelStyle.text} ${levelStyle.border}`}>
                        <Trophy className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.level}</span>
                      </span>

                      <span className="px-1.5 sm:px-2.5 py-0.5 rounded-full bg-black/80 text-gold-300 text-[11px] font-ui tabular-nums font-bold border border-gold-400/30 shrink-0">
                        {item.year}
                      </span>
                    </div>

                    {/* Bottom Laurel Plaque Banner */}
                    <div className="hidden sm:flex absolute bottom-3 left-3 right-3 items-center justify-between gap-2 text-xs text-white/95">
                      <span className="px-2.5 py-0.5 rounded-lg bg-black/75 border border-gold-400/40 text-gold-300 font-ui text-[11px] font-bold truncate max-w-[65%]">
                        {visual.laurelBadge}
                      </span>
                      <span className="text-[11px] font-ui text-white/90 truncate max-w-[32%]">
                        {visual.organizer}
                      </span>
                    </div>
                  </button>

                  {/* PLAQUE CARD BODY */}
                  <div className="p-2.5 sm:p-6 space-y-2 sm:space-y-4 flex-1 flex flex-col justify-between min-w-0">
                    <div className="space-y-1.5 sm:space-y-2.5">
                      <span className="text-[11px] uppercase font-ui font-bold text-brand-burgundy tracking-wide block truncate">
                        {item.category}
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedAchievement(item)}
                        className="block text-left w-full group/title cursor-pointer"
                      >
                        <h2 className="font-display font-bold text-xs sm:text-lg text-wine-950 group-hover/title:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                          {item.title}
                        </h2>
                      </button>

                      <p className="hidden sm:block text-xs text-neutral-dark line-clamp-2 leading-relaxed font-ui">
                        {item.description}
                      </p>

                      {/* Recipient Cadres Box */}
                      <div className="sm:p-3 sm:rounded-xl sm:bg-surface-ivory sm:border sm:border-neutral-border space-y-0.5 sm:space-y-1">
                        <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-ui uppercase tracking-wider text-neutral-muted">
                          <Users className="w-3 h-3 text-brand-burgundy" />
                          <span>Pemenang:</span>
                        </div>
                        <p className="font-ui sm:font-display font-medium sm:font-bold text-[11px] sm:text-xs text-neutral-dark sm:text-wine-950 truncate">
                          {item.cadre_names?.join(", ") || "Kader HIPMI Telkom"}
                        </p>
                      </div>
                    </div>

                    {/* CARD FOOTER */}
                    <div className="pt-2 sm:pt-3.5 border-t border-neutral-border flex items-center justify-between gap-1 sm:gap-2">
                      <span className="hidden sm:inline text-[11px] font-ui tabular-nums text-neutral-muted truncate">
                        {visual.certificateNumber}
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedAchievement(item)}
                        className="w-full sm:w-auto min-h-[38px] sm:min-h-[44px] inline-flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold text-brand-burgundy hover:text-brand-dark-wine group/btn shrink-0 px-2 rounded-lg sm:rounded-none bg-surface-ivory sm:bg-transparent cursor-pointer"
                      >
                        <span>Lihat Piagam</span>
                        <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover/btn:translate-x-1 transition-transform" />
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== 4. INTERACTIVE AWARD PLAQUE MODAL ==================== */}
        <ModalPortal isOpen={Boolean(selectedAchievement)} onClose={() => setSelectedAchievement(null)} lockScroll={false}>
        <AnimatePresence>
          {selectedAchievement && (() => {
            const visual = getAchievementVisual(selectedAchievement.id);
            return (
              <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {/* Backdrop */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setSelectedAchievement(null)}
                  className="fixed inset-0 bg-black/70"
                />

                {/* Modal Plaque Container */}
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="ach-modal-title"
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  className="relative w-full max-w-2xl overflow-hidden rounded-xl sm:rounded-2xl bg-gradient-to-b from-surface-warm-ivory via-surface-white to-surface-warm-white border border-brand-antique-gold/50 shadow-modal z-10 max-h-[90dvh] flex flex-col"
                >
                  {/* Close Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedAchievement(null)}
                    className="absolute top-3.5 right-3.5 z-30 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/80 hover:bg-black/90 text-white transition-colors shadow-lg cursor-pointer"
                    aria-label="Tutup piagam"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <div className="overflow-y-auto">
                    {/* Modal Cover Photo Banner */}
                    <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full bg-neutral-900 overflow-hidden">
                      <Image
                        src={selectedAchievement.documentation_url || visual.image}
                        alt={selectedAchievement.title}
                        fill
                        className="object-cover"
                        priority
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-wine-950 via-wine-950/40 to-transparent" />

                      {/* Top Badges */}
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-gold-400 text-wine-950 text-[11px] sm:text-xs font-ui tabular-nums font-bold uppercase shadow-sm">
                          🏆 {selectedAchievement.level} • {selectedAchievement.year}
                        </span>
                      </div>

                      {/* Bottom Banner Tags */}
                      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/95 font-ui">
                        <span className="px-2.5 py-0.5 rounded-lg bg-black/75 border border-gold-400/40 text-gold-300 font-bold text-[11px]">
                          {visual.laurelBadge}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-black/75 border border-white/20 text-white/95 text-[11px] tabular-nums">
                          {visual.certificateNumber}
                        </span>
                      </div>
                    </div>

                    {/* Plaque Content Body */}
                    <div className="p-5 sm:p-8 space-y-6">
                      <div className="space-y-3">
                        <span className="text-[11px] uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300 inline-block shadow-sm">
                          Kategori: {selectedAchievement.category}
                        </span>

                        <h2 id="ach-modal-title" className="font-display text-xl sm:text-2xl font-bold text-wine-950 leading-tight">
                          {selectedAchievement.title}
                        </h2>

                        <p className="text-xs text-neutral-muted font-ui">
                          Penyelenggara: <strong className="text-wine-950">{visual.organizer}</strong>
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed font-ui pt-3 border-t border-neutral-border">
                        {selectedAchievement.description}
                      </p>

                      {/* Kader Pengukir Prestasi */}
                      <div className="p-4 sm:p-5 rounded-xl bg-surface-ivory border border-neutral-border space-y-3">
                        <span className="text-[11px] text-neutral-muted font-ui uppercase tracking-wider block">
                          Kader Mahasiswa Pengukir Prestasi:
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {selectedAchievement.cadre_names?.map((name, idx) => (
                            <span
                              key={idx}
                              className="px-3 py-1.5 rounded-lg bg-surface-white border border-gold-300 text-wine-950 text-xs font-semibold flex items-center gap-2 shadow-sm"
                            >
                              <div className="w-5 h-5 rounded-full bg-brand-burgundy text-gold-200 text-[11px] font-bold flex items-center justify-center">
                                {name.charAt(0)}
                              </div>
                              <span>{name}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Official Verification Seal */}
                      <div className="p-4 rounded-xl bg-gradient-to-r from-gold-50/80 to-surface-ivory border border-gold-300/80 flex items-center gap-3.5 text-xs text-neutral-dark">
                        <ShieldCheck className="w-5 h-5 text-status-success shrink-0" />
                        <div>
                          <strong className="text-wine-950 block">Terverifikasi Resmi HIPMI CENTRAL</strong>
                          <span className="text-[11px] text-neutral-dark">
                            Portofolio kejuaraan ini telah diaudit dan disinkronkan dalam pangkalan data organisasi keanggotaan BPH ARTHAKARSA.
                          </span>
                        </div>
                      </div>

                      {/* Plaque Modal Footer Actions */}
                      <div className="pt-4 border-t border-neutral-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setBurstCount((prev) => prev + 1);
                          }}
                          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-gold-500 to-amber-400 hover:from-gold-600 hover:to-amber-500 text-wine-950 font-bold text-xs shadow-card transition-all active:scale-95 cursor-pointer"
                        >
                          <PartyPopper className="w-3.5 h-3.5" />
                          <span>Rayakan Prestasi 🎉</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedAchievement(null)}
                          className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-card hover:bg-gold-50 text-wine-950 border border-neutral-border text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Tutup Piagam
                        </button>
                      </div>

                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })()}
        </AnimatePresence>
        </ModalPortal>

      </div>
    </PublicShell>
  );
}
