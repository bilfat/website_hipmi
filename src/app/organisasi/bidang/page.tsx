"use client";

import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  ArrowRight,
  FolderKanban,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { getFieldMeta } from "@/lib/ui/visuals";

export default function FieldsListPage() {
  const { store } = useAppData();

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12 pb-16">
        
        {/* ==================== 1. EDITORIAL HEADER ==================== */}
        <section className="relative pt-4 sm:pt-6 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-50/90 border border-gold-300 text-brand-burgundy text-[11px] font-ui font-bold tracking-wide shadow-sm">
            <FolderKanban className="w-3.5 h-3.5 text-gold-700 shrink-0" />
            <span>STRUKTUR ORGANISASI • KABINET ARTHAKARSA</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-2.5 sm:space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950 tracking-tight leading-[1.15]">
                Empat Bidang Utama ARTHAKARSA
              </h1>
              <p className="text-xs sm:text-base text-neutral-dark leading-relaxed font-ui">
                Empat pilar strategis kepengurusan HIPMI PT Universitas Telkom periode 2026/2027.
                Setiap bidang menaungi kompartemen pelaksana operasional untuk merealisasikan visi kemandirian wirausaha muda.
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-3 bg-surface-card p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border border-neutral-border shadow-card shrink-0 w-full sm:w-auto">
              <div className="px-2 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl bg-gold-50/80 border border-gold-200 text-center">
                <span className="block text-sm font-ui tabular-nums font-bold text-brand-burgundy">
                  {store.fields.length}
                </span>
                <span className="text-[11px] text-neutral-dark font-ui">Bidang Utama</span>
              </div>
              <div className="px-2 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl bg-surface-ivory border border-neutral-border text-center">
                <span className="block text-sm font-ui tabular-nums font-bold text-wine-950">
                  {store.compartments.length}
                </span>
                <span className="text-[11px] text-neutral-dark font-ui">Kompartemen</span>
              </div>
              <div className="px-2 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl bg-status-success-surface border border-status-success/25 text-center">
                <span className="block text-sm font-ui tabular-nums font-bold text-status-success">
                  {store.projects.length}
                </span>
                <span className="text-[11px] text-status-success font-ui">Program Kerja</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. EMPAT BIDANG BENTO / GRID ==================== */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {store.fields.map((field) => {
            const compartments = store.compartments.filter((c) => c.field_id === field.id);
            const projects = store.projects.filter((p) => p.field_id === field.id);
            const meta = getFieldMeta(field.code || field.id);
            const fieldMandat = (field as typeof field & { mandate?: string }).mandate || meta.mandat;
            const fieldFocusAreas =
              ((field as typeof field & { focus_areas?: string[] }).focus_areas?.length
                ? (field as typeof field & { focus_areas?: string[] }).focus_areas
                : meta.focusAreas) || [];

            return (
              <div
                key={field.id}
                className="group relative rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover hover:border-brand-antique-gold/60 transition-all duration-300 overflow-hidden flex flex-col justify-between"
              >
                {/* Subtle Thematic Top Border */}
                <div
                  className="h-1 w-full"
                  style={{ backgroundColor: meta.themeColor.accent }}
                />

                <div className="p-4 sm:p-6 space-y-5">
                  
                  {/* Top Header with 3D Mascot Icon & Code */}
                  <div className="flex items-start justify-between gap-3 sm:gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      {/* Mascot / Logo Image Container */}
                      <div className="relative w-16 h-16 sm:w-20 sm:h-20 p-2 rounded-xl sm:rounded-2xl bg-surface-warm-white border border-neutral-border shadow-sm group-hover:scale-[1.03] transition-transform duration-300 shrink-0 flex items-center justify-center">
                        <div className="relative w-full h-full">
                          <Image
                            src={meta.icon3D}
                            alt={field.name}
                            fill
                            className="object-contain"
                            sizes="80px"
                          />
                        </div>
                      </div>

                      <div className="space-y-1 min-w-0">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-ui tabular-nums font-bold tracking-wide border ${meta.themeColor.bgBadge} ${meta.themeColor.textBadge} ${meta.themeColor.border}`}>
                          {field.code}
                        </span>
                        <h2 className="font-display font-bold text-lg sm:text-xl text-wine-950 group-hover:text-brand-burgundy transition-colors">
                          {field.name}
                        </h2>
                      </div>
                    </div>

                    {/* Proker Counter Pill */}
                    <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-ivory text-neutral-dark text-xs font-ui tabular-nums font-medium border border-neutral-border shrink-0">
                      <FolderKanban className="w-3.5 h-3.5 text-brand-burgundy" />
                      <span>{projects.length} Proker</span>
                    </span>
                  </div>

                  {/* Mandat Tagline */}
                  <div className="p-3.5 rounded-xl bg-surface-ivory border border-neutral-border">
                    <span className="text-[11px] font-ui uppercase tracking-wider text-neutral-muted block">
                      Mandat Strategis Pilar:
                    </span>
                    <p className="text-xs sm:text-sm font-display font-bold text-wine-950 mt-0.5">
                      &ldquo;{fieldMandat}&rdquo;
                    </p>
                  </div>

                  {/* Description */}
                  <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed font-ui">
                    {field.description}
                  </p>

                  {/* Pimpinan (Kabid) Profil Box */}
                  <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-surface-ivory to-gold-50/40 border border-neutral-border flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-brand-burgundy text-gold-200 flex items-center justify-center font-display font-bold text-base shrink-0 shadow-sm">
                      {field.leader_name.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-wine-950 text-xs sm:text-sm truncate block font-display">
                          {field.leader_name}
                        </strong>
                        <span className="text-[11px] font-ui px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy font-bold shrink-0">
                          Kabid
                        </span>
                      </div>
                      <span className="text-[11px] font-ui text-neutral-muted truncate block">
                        {meta.leaderInfo.faculty}
                      </span>
                    </div>
                  </div>

                  {/* Fokus Strategis */}
                  {fieldFocusAreas.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[11px] font-ui font-bold uppercase text-neutral-dark tracking-wider block">
                        Fokus Utama Bidang:
                      </span>
                      <ul className="space-y-1.5">
                        {fieldFocusAreas.map((focus, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-xs font-ui text-neutral-dark">
                            <CheckCircle2 className="w-3.5 h-3.5 text-gold-700 shrink-0 mt-0.5" />
                            <span>{focus}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Kompartemen Binaan (Interactive Chips) */}
                  <div className="space-y-2 pt-3 border-t border-neutral-border">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-ui tabular-nums font-bold uppercase text-neutral-dark tracking-wider">
                        Kompartemen Binaan ({compartments.length}):
                      </span>
                      <span className="text-[11px] font-ui text-neutral-muted">Klik untuk buka</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {compartments.map((comp) => (
                        <Link
                          key={comp.id}
                          href={`/organisasi/kompartemen/${comp.id}`}
                          className="min-h-[44px] sm:min-h-0 group/chip inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl bg-surface-ivory hover:bg-gold-50 text-wine-950 border border-neutral-border hover:border-brand-antique-gold/60 text-xs font-ui font-medium transition-all shadow-sm"
                        >
                          <span className="font-ui tabular-nums text-[11px] font-bold text-brand-burgundy bg-gold-100 px-1.5 py-0.5 rounded">
                            {comp.code}
                          </span>
                          <span className="group-hover/chip:text-brand-burgundy transition-colors">{comp.name}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-neutral-muted group-hover/chip:translate-x-0.5 transition-transform" />
                        </Link>
                      ))}
                    </div>
                  </div>

                </div>

                {/* ==================== DUAL ACTION FOOTER ==================== */}
                <div className="p-4 sm:p-5 bg-surface-ivory/60 border-t border-neutral-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
                  <Link
                    href={`/organisasi/program-kerja?bidang=${field.id}`}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-surface-white hover:bg-gold-50 text-wine-950 border border-neutral-border text-xs font-ui font-semibold shadow-sm hover:border-brand-antique-gold/60 transition-all text-center tabular-nums"
                  >
                    <FolderKanban className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                    <span>Lihat Proker Bidang Ini ({projects.length})</span>
                  </Link>

                  <Link
                    href={`/organisasi/bidang/${field.id}`}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-ui font-semibold shadow-sm hover:shadow-card transition-all text-center"
                  >
                    <span>Detail Profil Bidang</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </Link>
                </div>

              </div>
            );
          })}
        </div>

      </div>
    </PublicShell>
  );
}
