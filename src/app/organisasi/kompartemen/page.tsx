"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  Building2,
  ArrowRight,
  FolderKanban,
  Search,
  X,
  SlidersHorizontal,
} from "lucide-react";
import { BIDANG_ICONS } from "@/lib/ui/visuals";

export default function CompartmentsListPage() {
  const { store } = useAppData();
  const [selectedFieldFilter, setSelectedFieldFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Filter compartments
  const filteredCompartments = useMemo(() => {
    return store.compartments.filter((comp) => {
      // Field filter
      if (selectedFieldFilter !== "all" && comp.field_id !== selectedFieldFilter) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchName = comp.name.toLowerCase().includes(query);
        const matchLeader = comp.leader_name.toLowerCase().includes(query);
        const matchDesc = comp.description.toLowerCase().includes(query);
        if (!matchName && !matchLeader && !matchDesc) return false;
      }

      return true;
    });
  }, [store.compartments, selectedFieldFilter, searchQuery]);

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12 pb-16">
        
        {/* ==================== 1. EDITORIAL HEADER ==================== */}
        <section className="relative pt-4 sm:pt-6 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-50/90 border border-gold-300 text-brand-burgundy text-[11px] font-ui font-bold tracking-wide shadow-sm">
            <Building2 className="w-3.5 h-3.5 text-gold-700 shrink-0" />
            <span>UNIT PELAKSANA SPESIALIS • KABINET ARTHAKARSA</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950 tracking-tight leading-[1.15]">
                Delapan Kompartemen Kerja ARTHAKARSA
              </h1>
              <p className="text-xs sm:text-base text-neutral-dark leading-relaxed font-ui">
                Garda terdepan unit operasional teknis kepengurusan yang mengemban tugas spesifik pada pembinaan kader,
                inkubasi bisnis mahasiswa, penggalangan kerjasama mitra, publikasi media, dan riset teknologi.
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="flex flex-wrap items-center gap-3 bg-surface-card p-2.5 rounded-2xl border border-neutral-border shadow-card shrink-0">
              <div className="px-3.5 py-1.5 rounded-xl bg-gold-50/80 border border-gold-200 text-center">
                <span className="block text-sm font-ui tabular-nums font-bold text-brand-burgundy">8</span>
                <span className="text-[11px] text-neutral-dark font-ui">Kompartemen</span>
              </div>
              <div className="px-3.5 py-1.5 rounded-xl bg-surface-ivory border border-neutral-border text-center">
                <span className="block text-sm font-ui tabular-nums font-bold text-wine-950">4</span>
                <span className="text-[11px] text-neutral-dark font-ui">Induk Bidang</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. FILTER INDUK BIDANG & PENCARIAN ==================== */}
        <section className="space-y-4 pt-2">
          
          {/* Search bar & count */}
          <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-muted absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama kompartemen atau nama kepala..."
                className="w-full min-h-[44px] pl-11 pr-12 py-2.5 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-sm font-ui text-wine-950 placeholder:text-neutral-muted/80 focus:outline-none focus:border-brand-burgundy focus:ring-2 focus:ring-brand-burgundy/10 shadow-sm transition-all"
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

            <div className="text-xs font-ui text-neutral-dark flex items-center gap-2">
              <span>
                Menampilkan <strong className="text-wine-950 font-ui tabular-nums">{filteredCompartments.length}</strong> dari 8 Kompartemen
              </span>
              {(selectedFieldFilter !== "all" || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFieldFilter("all");
                    setSearchQuery("");
                  }}
                  className="min-h-[44px] sm:min-h-0 px-2 text-brand-burgundy hover:text-brand-dark-wine font-semibold underline text-xs"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Filter Tab Induk Bidang */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-ui font-bold uppercase text-neutral-dark flex items-center gap-1.5">
              <SlidersHorizontal className="w-3 h-3 text-brand-burgundy" />
              Filter Berdasarkan Induk Bidang:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedFieldFilter("all")}
                className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-ui font-medium transition-all ${
                  selectedFieldFilter === "all"
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "bg-surface-card hover:bg-gold-50 text-neutral-dark border border-neutral-border"
                }`}
              >
                Semua Kompartemen (8)
              </button>

              {store.fields.map((field) => {
                const isSelected = selectedFieldFilter === field.id;
                const icon = BIDANG_ICONS[field.id];
                const count = store.compartments.filter((c) => c.field_id === field.id).length;

                return (
                  <button
                    key={field.id}
                    type="button"
                    onClick={() => setSelectedFieldFilter(field.id)}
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
                    <span>{field.code}: {field.name.replace(/Bidang \d+:\s*/, "")} ({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

        </section>

        {/* ==================== 3. KOMPARTEMEN CARDS GRID ==================== */}
        {filteredCompartments.length === 0 ? (
          <div className="py-12 sm:py-16 px-6 text-center rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-gold-50 border border-gold-200 flex items-center justify-center mx-auto text-brand-burgundy">
              <Building2 className="w-8 h-8 opacity-70" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-wine-950">
                Tidak ada kompartemen yang sesuai
              </h2>
              <p className="font-ui text-xs text-neutral-dark">
                Silakan ubah kata kunci atau pilih tab filter bidang lainnya.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedFieldFilter("all");
                setSearchQuery("");
              }}
              className="min-h-[44px] px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-ui font-semibold"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {filteredCompartments.map((comp) => {
              const parentField = store.fields.find((f) => f.id === comp.field_id);
              const projects = store.projects.filter((p) => p.compartment_id === comp.id);
              const fieldIcon = parentField ? BIDANG_ICONS[parentField.id] : null;

              // Color accents based on parent field
              const fieldStyleMap: Record<string, { badge: string; text: string; border: string }> = {
                "field-demo-01": { badge: "bg-brand-burgundy/10", text: "text-brand-burgundy", border: "border-brand-burgundy/30" },
                "field-demo-02": { badge: "bg-amber-500/10", text: "text-amber-800", border: "border-amber-500/30" },
                "field-demo-03": { badge: "bg-blue-500/10", text: "text-blue-800", border: "border-blue-500/30" },
                "field-demo-04": { badge: "bg-rose-500/10", text: "text-rose-900", border: "border-rose-500/30" },
              };
              const style = (parentField && fieldStyleMap[parentField.id]) || {
                badge: "bg-gold-50",
                text: "text-brand-burgundy",
                border: "border-gold-300",
              };

              return (
                <div
                  key={comp.id}
                  className="group rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover hover:border-brand-antique-gold/60 transition-all duration-300 p-4 sm:p-5 flex flex-col justify-between hover:-translate-y-0.5"
                >
                  <div className="space-y-3 sm:space-y-4">
                    
                    {/* Header Bar: Code + Parent Field Chip */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-surface-warm-white border border-gold-300 flex items-center justify-center font-ui tabular-nums font-bold text-brand-burgundy text-[11px] sm:text-xs shadow-sm group-hover:scale-105 transition-transform shrink-0">
                        {comp.code}
                      </span>

                      {parentField && (
                        <Link
                          href={`/organisasi/bidang/${parentField.id}`}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-ui tabular-nums font-bold border transition-colors hover:opacity-80 ${style.badge} ${style.text} ${style.border}`}
                          title={`Buka Induk: ${parentField.name}`}
                        >
                          {fieldIcon && (
                            <span className="relative w-3 h-3 shrink-0">
                              <Image src={fieldIcon} alt="" fill className="object-contain" />
                            </span>
                          )}
                          <span>Induk: {parentField.code}</span>
                        </Link>
                      )}
                    </div>

                    {/* Title & Leader */}
                    <div className="space-y-1.5">
                      <Link href={`/organisasi/kompartemen/${comp.id}`} className="block">
                        <h2 className="font-display font-bold text-base sm:text-lg text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                          {comp.name}
                        </h2>
                      </Link>

                      <div className="flex items-center gap-2 text-xs font-ui">
                        <div className="w-6 h-6 rounded-full bg-gold-100 text-brand-burgundy font-display font-bold text-[11px] flex items-center justify-center shrink-0">
                          {comp.leader_name.charAt(0)}
                        </div>
                        <span className="text-neutral-dark truncate">
                          Kakom: <strong className="text-wine-950">{comp.leader_name}</strong>
                        </span>
                      </div>
                    </div>

                    {/* Description */}
                    <p className="text-xs font-ui text-neutral-dark line-clamp-3 leading-relaxed">
                      {comp.description}
                    </p>

                    {/* Pratinjau Program Kerja Nyata */}
                    <div className="p-3 rounded-xl bg-surface-ivory border border-neutral-border space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-ui uppercase tracking-wider text-neutral-muted">
                        <span className="flex items-center gap-1">
                          <FolderKanban className="w-3 h-3 text-brand-burgundy shrink-0" />
                          <span>Amanah:</span>
                        </span>
                        <strong className="text-wine-950 font-bold tabular-nums">{projects.length} Proker</strong>
                      </div>

                      {projects.length > 0 ? (
                        <div className="space-y-1.5">
                          {projects.slice(0, 2).map((p) => (
                            <Link
                              key={p.id}
                              href={`/organisasi/program-kerja/${p.id}`}
                              className="group/item flex items-center justify-between gap-2 text-xs p-1.5 rounded-lg hover:bg-gold-50/80 transition-colors"
                            >
                              <span className="truncate text-wine-950 group-hover/item:text-brand-burgundy font-ui font-medium text-[11px]">
                                • {p.name}
                              </span>
                              <span className={`text-[11px] px-1.5 py-0.5 rounded font-ui font-semibold shrink-0 uppercase ${
                                p.operational_status === "ongoing"
                                  ? "bg-status-success-surface text-status-success"
                                  : p.operational_status === "post_event" || p.operational_status === "archived"
                                  ? "bg-status-info-surface text-status-info"
                                  : "bg-surface-card text-neutral-dark border border-neutral-border"
                              }`}>
                                {p.operational_status}
                              </span>
                            </Link>
                          ))}
                          {projects.length > 2 && (
                            <span className="text-[11px] font-ui text-neutral-muted block text-right pt-0.5">
                              +{projects.length - 2} lainnya
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-ui text-neutral-muted italic block">
                          Tata kelola internal
                        </span>
                      )}
                    </div>

                  </div>

                  {/* Footer Actions */}
                  <div className="pt-3 mt-3 border-t border-neutral-border flex items-center justify-between gap-2">
                    <span className="text-[11px] text-neutral-muted font-ui tabular-nums">
                      {comp.code}
                    </span>

                    <Link
                      href={`/organisasi/kompartemen/${comp.id}`}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine group/btn"
                    >
                      <span>Detail</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-1 transition-transform" />
                    </Link>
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
