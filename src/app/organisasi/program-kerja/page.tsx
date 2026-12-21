"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  Calendar,
  MapPin,
  ArrowRight,
  Search,
  X,
  SlidersHorizontal,
  Clock,
  FolderKanban,
  ExternalLink,
  TrendingUp,
} from "lucide-react";
import { getProjectVisual, BIDANG_ICONS } from "@/lib/ui/visuals";

export default function PublicProjectsDirectoryPage() {
  const { store } = useAppData();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [fieldFilter, setFieldFilter] = useState<string>("all");

  // Read URL query params on mount for direct deep linking from Bidang or Kompartemen pages
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const b = params.get("bidang");
      if (b) setFieldFilter(b);
      const s = params.get("status");
      if (s) setStatusFilter(s);
    }
  }, []);

  // Get all published projects (or ongoing projects)
  const publishedProjects = useMemo(() => {
    return store.projects.filter(
      (p) => p.publication_status === "published" || p.operational_status === "ongoing"
    );
  }, [store.projects]);

  // Filter projects by search, status, and bidang
  const filteredProjects = useMemo(() => {
    return publishedProjects.filter((proj) => {
      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchName = proj.name.toLowerCase().includes(query);
        const matchPurpose = proj.purpose.toLowerCase().includes(query);
        const matchLocation = proj.location.toLowerCase().includes(query);
        if (!matchName && !matchPurpose && !matchLocation) return false;
      }

      // Status filter
      if (statusFilter !== "all" && proj.operational_status !== statusFilter) {
        return false;
      }

      // Field filter
      if (fieldFilter !== "all" && proj.field_id !== fieldFilter) {
        return false;
      }

      return true;
    });
  }, [publishedProjects, searchQuery, statusFilter, fieldFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = publishedProjects.length;
    const ongoing = publishedProjects.filter((p) => p.operational_status === "ongoing").length;
    const planned = publishedProjects.filter((p) => p.operational_status === "planned").length;
    const completed = publishedProjects.filter(
      (p) => p.operational_status === "post_event" || p.operational_status === "archived"
    ).length;
    return { total, ongoing, planned, completed };
  }, [publishedProjects]);

  // Flagship Project
  const flagshipProject = useMemo(() => {
    return publishedProjects.find((p) => p.operational_status === "ongoing") || publishedProjects[0];
  }, [publishedProjects]);

  const flagshipVisual = flagshipProject ? getProjectVisual(flagshipProject.id) : null;
  const flagshipField = flagshipProject ? store.fields.find((f) => f.id === flagshipProject.field_id) : null;
  const flagshipComp = flagshipProject ? store.compartments.find((c) => c.id === flagshipProject.compartment_id) : null;
  const activeCabinet = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];

  const flagshipCoverSrc = flagshipProject && flagshipVisual
    ? (flagshipProject as typeof flagshipProject & { cover_url?: string }).cover_url || flagshipProject.logo_url || flagshipVisual.image
    : "";
  const isFlagshipFallbackLogo = flagshipCoverSrc.includes("logo_hipmi.png");

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setFieldFilter("all");
  };

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12 pb-16">
        
        {/* ==================== 1. EDITORIAL HEADER ==================== */}
        <section className="relative pt-4 sm:pt-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-50/90 border border-gold-300 text-brand-burgundy text-[11px] font-ui font-bold tracking-wide shadow-sm">
            <FolderKanban className="w-3.5 h-3.5 text-gold-700 shrink-0" />
            <span>DIREKTORI PROGRAM KERJA • KABINET ARTHAKARSA</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6">
            <div className="max-w-3xl space-y-2.5 sm:space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950 tracking-tight leading-[1.15]">
                Inisiatif Nyata &amp; Program Kerja Unggulan
              </h1>
              <p className="text-xs sm:text-base text-neutral-dark leading-relaxed font-ui">
                Eksplorasi seluruh agenda strategis, pelatihan kepemimpinan, pameran wirausaha mahasiswa,
                serta kemitraan ekosistem bisnis yang diinisiasi oleh 4 Bidang Utama HIPMI Perguruan Tinggi Telkom University.
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-3 bg-surface-card p-2 rounded-xl sm:rounded-2xl border border-neutral-border shadow-card shrink-0 w-full sm:w-auto">
              <div className="px-3 py-1.5 rounded-lg sm:rounded-xl bg-gold-50/80 border border-gold-200 text-center">
                <span className="block text-xs font-ui tabular-nums font-bold text-brand-burgundy">{stats.total}</span>
                <span className="text-[11px] text-neutral-dark font-ui">Total Proker</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg sm:rounded-xl bg-status-success-surface border border-status-success/25 text-center">
                <span className="block text-xs font-ui tabular-nums font-bold text-status-success">{stats.ongoing}</span>
                <span className="text-[11px] text-status-success font-ui">Berjalan</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg sm:rounded-xl bg-status-warning-surface border border-status-warning/25 text-center">
                <span className="block text-xs font-ui tabular-nums font-bold text-amber-800">{stats.planned}</span>
                <span className="text-[11px] text-amber-800 font-ui">Terencana</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg sm:rounded-xl bg-status-info-surface border border-status-info/25 text-center">
                <span className="block text-xs font-ui tabular-nums font-bold text-status-info">{stats.completed}</span>
                <span className="text-[11px] text-status-info font-ui">Selesai</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. FEATURED FLAGSHIP SPOTLIGHT ==================== */}
        {flagshipProject && flagshipVisual && !searchQuery && fieldFilter === "all" && statusFilter === "all" && (
          <section className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-gradient-to-br from-brand-dark-wine via-brand-burgundy to-wine-950 text-white shadow-floating border border-brand-antique-gold/30">
            <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-8 items-center p-4 sm:p-6 lg:p-8">
              
              {/* Left Column: Image Banner */}
              <div className={`lg:col-span-5 relative group overflow-hidden rounded-xl sm:rounded-2xl aspect-[16/10] sm:aspect-[16/9] lg:aspect-[4/3] border border-brand-antique-gold/30 shadow-card ${isFlagshipFallbackLogo ? "bg-surface-warm-white" : ""}`}>
                <Image
                  src={flagshipCoverSrc}
                  alt={flagshipProject.name}
                  fill
                  className={
                    isFlagshipFallbackLogo
                      ? "object-contain p-6"
                      : "object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                  }
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  priority
                />
                {!isFlagshipFallbackLogo && (
                  <div className="absolute inset-0 bg-gradient-to-t from-wine-950/90 via-wine-950/30 to-transparent" />
                )}
                
                {/* Badges Over Image */}
                <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-success text-white text-[11px] font-ui font-bold shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse motion-reduce:animate-none" />
                    {flagshipProject.operational_status === "ongoing"
                      ? "Sedang Berjalan (Ongoing)"
                      : flagshipProject.operational_status === "planned"
                      ? "Terencana (Planned)"
                      : flagshipProject.operational_status === "post_event"
                      ? "Selesai (Post-Event)"
                      : "Arsip"}
                  </span>
                </div>

                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-ui">
                  <span className={`px-2.5 py-0.5 rounded-lg border ${isFlagshipFallbackLogo ? "bg-brand-deep-wine/85 text-gold-200 border-brand-antique-gold/30" : "bg-brand-deep-wine/75 text-gold-200 border-brand-antique-gold/30"}`}>
                    {flagshipField ? `${flagshipField.code} • ${flagshipField.name}` : flagshipComp?.name || "HIPMI PT Telkom"}
                  </span>
                </div>
              </div>

              {/* Right Column: Content Details */}
              <div className="lg:col-span-7 space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-gold-400/20 border border-brand-antique-gold/40 text-gold-200 text-[11px] font-ui font-bold uppercase tracking-wider">
                    ★ Program Kerja Unggulan (Flagship)
                  </span>
                  <span className="text-xs text-white/80 font-ui tabular-nums">
                    {activeCabinet?.period || "Periode Aktif"}
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-white tracking-tight">
                    {flagshipProject.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-2xl font-ui">
                    {flagshipProject.purpose} {flagshipProject.description}
                  </p>
                </div>

                {/* Progress Tracker */}
                <div className="p-4 rounded-xl sm:rounded-2xl bg-white/10 border border-white/15 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-ui">
                    <span className="text-gold-200 font-medium flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-brand-antique-gold shrink-0" />
                      Status Eksekusi: <strong className="text-white">{flagshipVisual.progressStage}</strong>
                    </span>
                    <span className="tabular-nums font-bold text-gold-200">{flagshipVisual.progress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-antique-gold to-gold-300 transition-all duration-1000"
                      style={{ width: `${flagshipVisual.progress}%` }}
                    />
                  </div>
                </div>

                {/* Event Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-ui text-white/90">
                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/10 border border-white/15">
                    <Calendar className="w-4 h-4 text-brand-antique-gold shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[11px] text-white/75 block uppercase">Puncak Acara:</span>
                      <strong className="tabular-nums">
                        {flagshipProject.hide_main_event_date_public || !flagshipProject.main_event_date
                          ? "Segera Diumumkan"
                          : new Date(flagshipProject.main_event_date).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            })}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/10 border border-white/15">
                    <MapPin className="w-4 h-4 text-brand-antique-gold shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[11px] text-white/75 block uppercase">Lokasi Pelaksanaan:</span>
                      <strong className="truncate block">{flagshipProject.location}</strong>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <Link
                    href={`/organisasi/program-kerja/${flagshipProject.id}`}
                    className="min-h-[44px] px-6 py-3 rounded-full bg-brand-antique-gold hover:bg-gold-200 text-wine-950 font-ui font-bold text-xs sm:text-sm shadow-card transition-all flex items-center justify-center gap-2"
                  >
                    <span>Eksplorasi Detail Flagship</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <Link
                    href="/aktivitas/agenda"
                    className="min-h-[44px] px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-ui font-medium text-xs sm:text-sm border border-white/25 transition-all flex items-center justify-center gap-2"
                  >
                    <span>Cek Tiket &amp; Rundown</span>
                    <ExternalLink className="w-3.5 h-3.5 text-white/80" />
                  </Link>
                </div>

              </div>

            </div>
          </section>
        )}

        {/* ==================== 3. SEARCH & DUAL FILTER CONTROL ==================== */}
        <section className="space-y-4 pt-2">
          
          {/* Top Bar: Search Input & Active Counts */}
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-neutral-muted absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari program kerja berdasarkan nama, kata kunci, atau lokasi..."
                className="w-full min-h-[44px] pl-11 pr-12 py-3 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-xs sm:text-sm font-ui text-wine-950 placeholder:text-neutral-muted focus:outline-none focus:border-brand-burgundy focus:ring-2 focus:ring-brand-burgundy/10 shadow-sm transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full hover:bg-neutral-border/40 text-neutral-dark"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Result count & reset */}
            <div className="flex items-center justify-between md:justify-end gap-3 text-xs font-ui text-neutral-dark">
              <span>
                Menampilkan <strong className="text-wine-950 tabular-nums">{filteredProjects.length}</strong> program kerja
              </span>
              {(searchQuery || statusFilter !== "all" || fieldFilter !== "all") && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[44px] sm:min-h-0 px-2 text-brand-burgundy hover:text-brand-dark-wine font-semibold underline underline-offset-4 text-xs transition-colors"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {/* Filter Row 1: Filter by Bidang */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-ui font-bold uppercase text-neutral-dark flex items-center gap-1.5">
              <SlidersHorizontal className="w-3 h-3 text-brand-burgundy" />
              Filter Bidang Organisasi:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFieldFilter("all")}
                className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-ui font-medium transition-all ${
                  fieldFilter === "all"
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "bg-surface-card hover:bg-gold-50 text-neutral-dark border border-neutral-border"
                }`}
              >
                Semua Bidang
              </button>

              {store.fields.map((field) => {
                const isSelected = fieldFilter === field.id;
                const icon = BIDANG_ICONS[field.id];

                return (
                  <button
                    key={field.id}
                    type="button"
                    onClick={() => setFieldFilter(field.id)}
                    className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-ui transition-all ${
                      isSelected
                        ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                        : "bg-surface-card hover:bg-gold-50 text-neutral-dark border border-neutral-border"
                    }`}
                  >
                    {icon && (
                      <span className="relative w-3.5 h-3.5 shrink-0">
                        <Image src={icon} alt="" fill className="object-contain" />
                      </span>
                    )}
                    <span>{field.code}: {field.name.replace(/Bidang \d+:\s*/, "")}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter Row 2: Filter by Status */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-ui font-bold uppercase text-neutral-dark flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-gold-700" />
              Filter Status Operasional:
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: "Semua Status" },
                { id: "ongoing", label: "Sedang Berjalan (Ongoing)" },
                { id: "planned", label: "Direncanakan (Planned)" },
                { id: "post_event", label: "Selesai (Post-Event)" },
                { id: "archived", label: "Arsip (Archived)" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-ui transition-all ${
                    statusFilter === tab.id
                      ? "bg-wine-950 text-gold-200 font-semibold shadow-sm"
                      : "bg-surface-card hover:bg-gold-50/60 text-neutral-dark border border-neutral-border"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

        </section>

        {/* ==================== 4. EDITORIAL PROJECTS GRID ==================== */}
        {filteredProjects.length === 0 ? (
          /* Empty State */
          <div className="py-12 sm:py-16 px-5 sm:px-6 text-center rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-gold-50 border border-gold-200 flex items-center justify-center mx-auto text-brand-burgundy">
              <FolderKanban className="w-8 h-8 opacity-70" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-wine-950">
                Tidak ada program kerja yang cocok
              </h2>
              <p className="font-ui text-xs text-neutral-dark leading-relaxed">
                Kami tidak menemukan program kerja dengan kata kunci atau kombinasi filter tersebut. Coba ubah pencarian Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-ui font-semibold hover:bg-brand-dark-wine transition-colors shadow-sm"
            >
              Reset Semua Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {filteredProjects.map((proj) => {
              const comp = store.compartments.find((c) => c.id === proj.compartment_id);
              const field = store.fields.find((f) => f.id === proj.field_id);
              const visual = getProjectVisual(proj.id);
              const fieldIcon = field ? BIDANG_ICONS[field.id] : null;
              const coverSrc = (proj as typeof proj & { cover_url?: string }).cover_url || proj.logo_url || visual.image;
              const isFallbackLogo = coverSrc.includes("logo_hipmi.png");

              // Status badge config
              const statusConfig: Record<string, { label: string; badgeClass: string; dot: boolean }> = {
                ongoing: {
                  label: "Sedang Berjalan",
                  badgeClass: "bg-status-success text-white border-status-success/40 shadow-sm",
                  dot: true,
                },
                planned: {
                  label: "Direncanakan",
                  badgeClass: "bg-amber-800 text-white border-amber-700/40 shadow-sm",
                  dot: false,
                },
                completed: {
                  label: "Selesai",
                  badgeClass: "bg-status-info text-white border-status-info/40 shadow-sm",
                  dot: false,
                },
                post_event: {
                  label: "Selesai",
                  badgeClass: "bg-status-info text-white border-status-info/40 shadow-sm",
                  dot: false,
                },
                archived: {
                  label: "Arsip",
                  badgeClass: "bg-neutral-dark text-white border-neutral-muted/40",
                  dot: false,
                },
                draft: {
                  label: "Draft",
                  badgeClass: "bg-neutral-muted text-white border-neutral-light/40",
                  dot: false,
                },
                cancelled: {
                  label: "Dibatalkan",
                  badgeClass: "bg-status-error text-white border-status-error/40",
                  dot: false,
                },
              };
              const activeStatus = statusConfig[proj.operational_status] || {
                label: proj.operational_status,
                badgeClass: "bg-neutral-dark text-white border-neutral-muted/40",
                dot: false,
              };

              return (
                <div
                  key={proj.id}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover hover:border-brand-antique-gold/60 transition-all duration-300 hover:-translate-y-0.5"
                >
                  {/* CARD COVER IMAGE CONTAINER (16:9 Aspect Ratio) */}
                  <div className={`relative aspect-[16/9] w-full overflow-hidden ${isFallbackLogo ? "bg-surface-warm-white border-b border-neutral-border" : "bg-neutral-900"}`}>
                    <Image
                      src={coverSrc}
                      alt={proj.name}
                      fill
                      className={
                        isFallbackLogo
                          ? "object-contain p-4"
                          : "object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                      }
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    />

                    {/* Gradient Overlay for contrast */}
                    {!isFallbackLogo && (
                      <div className="absolute inset-0 bg-gradient-to-t from-wine-950/85 via-wine-950/20 to-transparent" />
                    )}

                    {/* Top Badges */}
                    <div className="absolute top-2.5 inset-x-2.5 sm:top-3 sm:inset-x-3 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
                      {/* Status Badge */}
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-ui font-bold uppercase tracking-wide border ${activeStatus.badgeClass}`}
                      >
                        {activeStatus.dot && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse motion-reduce:animate-none" />
                        )}
                        <span>{activeStatus.label}</span>
                      </span>

                      {/* Field Badge */}
                      {field && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-deep-wine/85 text-gold-200 border border-brand-antique-gold/30 text-[11px] font-ui tabular-nums font-bold">
                          {fieldIcon && (
                            <span className="relative w-3 h-3 shrink-0">
                              <Image src={fieldIcon} alt="" fill className="object-contain" />
                            </span>
                          )}
                          <span>{field.code}</span>
                        </span>
                      )}
                    </div>

                    {/* Bottom Image Overlay Tag */}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-3 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <span className="px-2.5 py-0.5 rounded-md bg-brand-deep-wine/85 border border-white/20 font-ui text-[11px] text-gold-200 font-semibold">
                        {visual.tag}
                      </span>
                      {comp && (
                        <span className="text-[11px] font-ui tabular-nums text-white bg-brand-deep-wine/75 px-2 py-0.5 rounded">
                          {comp.code}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* CARD BODY */}
                  <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                    
                    <div className="space-y-2.5">
                      {/* Title */}
                      <Link href={`/organisasi/program-kerja/${proj.id}`} className="block">
                        <h2 className="font-display font-bold text-base sm:text-lg text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                          {proj.name}
                        </h2>
                      </Link>

                      {/* Purpose */}
                      <p className="text-xs font-ui text-neutral-dark line-clamp-2 leading-relaxed">
                        {proj.purpose}
                      </p>

                      {/* Progress Milestone Bar */}
                      <div className="p-3 rounded-xl bg-surface-ivory border border-neutral-border space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-ui">
                          <span className="text-neutral-dark truncate font-medium">
                            {visual.progressStage}
                          </span>
                          <span className="tabular-nums font-bold text-brand-burgundy shrink-0">
                            {visual.progress}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-wine-950/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              proj.operational_status === "post_event" || proj.operational_status === "archived"
                                ? "bg-status-info"
                                : proj.operational_status === "planned"
                                ? "bg-status-warning"
                                : "bg-gradient-to-r from-brand-burgundy to-gold-500"
                            }`}
                            style={{ width: `${visual.progress}%` }}
                          />
                        </div>
                      </div>

                      {/* Key Meta (Schedule & Venue) */}
                      <div className="space-y-1.5 pt-0.5 text-xs text-neutral-dark font-ui">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                          <span className="truncate tabular-nums">
                            {proj.hide_main_event_date_public ? (
                              <span className="font-semibold text-gold-700 bg-gold-50 px-2 py-0.5 rounded border border-gold-300 text-[11px]">
                                Segera Diumumkan
                              </span>
                            ) : (
                              <strong>{proj.main_event_date}</strong>
                            )}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-gold-700 shrink-0" />
                          <span className="truncate text-neutral-dark">{proj.location}</span>
                        </div>
                      </div>
                    </div>

                    {/* CARD FOOTER */}
                    <div className="pt-3 mt-1 border-t border-neutral-border flex items-center justify-between gap-2">
                      <span className="hidden sm:inline-block text-[11px] font-ui text-neutral-muted font-medium truncate max-w-[140px]">
                        {comp?.name || "Kompartemen"}
                      </span>

                      <Link
                        href={`/organisasi/program-kerja/${proj.id}`}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-ui font-semibold shadow-sm transition-all w-full sm:w-auto"
                      >
                        <span>Detail Proker</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </Link>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </PublicShell>
  );
}
