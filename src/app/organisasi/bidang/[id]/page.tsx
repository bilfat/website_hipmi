"use client";

import { use } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  ArrowLeft,
  ArrowRight,
  FolderKanban,
  CheckCircle2,
  Calendar,
  MapPin,
} from "lucide-react";
import { getFieldMeta, getProjectVisual } from "@/lib/ui/visuals";

export default function FieldDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const field = store.fields.find((f) => f.id === id);
  const compartments = store.compartments.filter((c) => c.field_id === field?.id);
  const projects = store.projects.filter((p) => p.field_id === field?.id);
  const meta = getFieldMeta(field?.code || field?.id || "");
  const fieldMandat = (field as (typeof field & { mandate?: string }) | undefined)?.mandate || meta.mandat;
  const fieldFocusAreas =
    ((field as (typeof field & { focus_areas?: string[] }) | undefined)?.focus_areas?.length
      ? (field as typeof field & { focus_areas?: string[] }).focus_areas
      : meta.focusAreas) || [];

  if (!field) {
    return (
      <PublicShell>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">Bidang Tidak Ditemukan</h1>
          <p className="font-ui text-neutral-dark text-sm">Bidang yang Anda cari tidak tersedia dalam direktori.</p>
          <Link
            href="/organisasi/bidang"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-ui font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Bidang</span>
          </Link>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12 pb-16">
        
        {/* Breadcrumb */}
        <div className="pt-2">
          <Link
            href="/organisasi/bidang"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 sm:py-1.5 rounded-full bg-surface-card hover:bg-gold-50 text-xs font-ui text-neutral-dark hover:text-brand-burgundy border border-neutral-border transition-colors shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Daftar Empat Bidang</span>
          </Link>
        </div>

        {/* HEADER PROFILE BANNER */}
        <div className="overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card relative">
          <div
            className="h-1.5 w-full"
            style={{ backgroundColor: meta.themeColor.accent }}
          />

          <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
              
              <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
                {/* Logo Icon */}
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-surface-warm-white border border-neutral-border shadow-sm shrink-0 flex items-center justify-center">
                  <div className="relative w-full h-full">
                    <Image
                      src={meta.icon3D}
                      alt={field.name}
                      fill
                      className="object-contain"
                      priority
                    />
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-ui tabular-nums font-bold tracking-wide border ${meta.themeColor.bgBadge} ${meta.themeColor.textBadge} ${meta.themeColor.border}`}>
                    {field.code} • KABINET ARTHAKARSA
                  </span>
                  <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950">
                    {field.name}
                  </h1>
                </div>
              </div>

              {/* Action: Langsung Lihat Proker */}
              <Link
                href={`/organisasi/program-kerja?bidang=${field.id}`}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-ui font-semibold shadow-sm inline-flex items-center justify-center gap-2 shrink-0 tabular-nums"
              >
                <FolderKanban className="w-4 h-4" />
                <span>Lihat Proker Bidang ({projects.length})</span>
              </Link>
            </div>

            {/* Mandat Tagline Box */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-surface-ivory border border-neutral-border">
              <span className="text-[11px] font-ui uppercase tracking-wider text-neutral-muted block">
                Mandat Strategis Pilar:
              </span>
              <p className="text-sm sm:text-base font-display font-bold text-wine-950 mt-1">
                &ldquo;{fieldMandat}&rdquo;
              </p>
            </div>

            {/* Description */}
            <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed font-ui">
              {field.description}
            </p>

            {/* Kabid Profile & Fokus Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {/* Leader Card */}
              <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-brand-burgundy text-gold-200 flex items-center justify-center font-display font-bold text-lg shrink-0 shadow-sm">
                  {field.leader_name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-ui uppercase text-brand-burgundy font-bold block">
                    Kepala Bidang (Kabid):
                  </span>
                  <strong className="text-wine-950 text-sm font-display block truncate">
                    {field.leader_name}
                  </strong>
                  <span className="text-xs font-ui text-neutral-muted block mt-0.5 truncate">
                    {meta.leaderInfo.faculty}
                  </span>
                </div>
              </div>

              {/* Quick Stats Card */}
              <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border flex items-center justify-around text-center">
                <div>
                  <span className="text-lg font-display tabular-nums font-bold text-wine-950 block">
                    {compartments.length}
                  </span>
                  <span className="text-[11px] font-ui text-neutral-muted uppercase">
                    Kompartemen Kerja
                  </span>
                </div>
                <div className="h-8 w-px bg-neutral-border" />
                <div>
                  <span className="text-lg font-display tabular-nums font-bold text-brand-burgundy block">
                    {projects.length}
                  </span>
                  <span className="text-[11px] font-ui text-neutral-muted uppercase">
                    Program Kerja Aktif
                  </span>
                </div>
              </div>
            </div>

            {/* Fokus Strategis */}
            {fieldFocusAreas.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-neutral-border">
                <span className="text-xs font-ui font-bold uppercase text-neutral-dark tracking-wider block">
                  Fokus Utama Pelaksanaan:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {fieldFocusAreas.map((area, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-surface-ivory/70 border border-neutral-border flex items-start gap-2 text-xs font-ui text-neutral-dark"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-gold-700 shrink-0 mt-0.5" />
                      <span>{area}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* ==================== 2. KOMPARTEMEN KERJA BINAAN ==================== */}
        <section className="space-y-6">
          <div>
            <span className="text-[11px] uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
              Unit Pelaksana
            </span>
            <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-wine-950 mt-2">
              Dua Kompartemen Pelaksana ({compartments.length})
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark mt-1">
              Unit spesialis di bawah naungan {field.name} yang bertugas mengeksekusi aksi nyata di lapangan.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {compartments.map((comp) => {
              const compProjects = store.projects.filter((p) => p.compartment_id === comp.id);

              return (
                <div
                  key={comp.id}
                  className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-3 py-1 rounded-lg bg-gold-50 text-brand-burgundy font-ui tabular-nums text-xs font-bold border border-gold-300">
                        {comp.code}
                      </span>
                      <span className="text-[11px] font-ui tabular-nums text-neutral-muted">
                        {compProjects.length} Proker Terkelola
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-lg text-wine-950">
                        {comp.name}
                      </h3>
                      <p className="font-ui text-[11px] text-neutral-muted mt-1">
                        Kepala Kompartemen: <strong className="text-wine-950">{comp.leader_name}</strong>
                      </p>
                      <p className="font-ui text-xs text-neutral-dark mt-2 leading-relaxed">
                        {comp.description}
                      </p>
                    </div>

                    {/* Proker chips inside compartment */}
                    {compProjects.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-neutral-border">
                        <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                          Agenda Program:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {compProjects.map((p) => (
                            <Link
                              key={p.id}
                              href={`/organisasi/program-kerja/${p.id}`}
                              className="min-h-[44px] sm:min-h-0 inline-flex items-center px-3 py-1.5 rounded-lg bg-surface-ivory text-neutral-black hover:text-brand-burgundy border border-neutral-border text-xs font-ui font-medium transition-colors"
                            >
                              {p.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-neutral-border flex items-center justify-end">
                    <Link
                      href={`/organisasi/kompartemen/${comp.id}`}
                      className="min-h-[44px] sm:min-h-0 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine flex items-center gap-1 group"
                    >
                      <span>Buka Profil Kompartemen</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ==================== 3. PROGRAM KERJA DI BAWAH BIDANG INI ==================== */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
                Aksi Nyata
              </span>
              <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-wine-950 mt-2">
                Program Kerja Bidang ({projects.length})
              </h2>
            </div>

            <Link
              href={`/organisasi/program-kerja?bidang=${field.id}`}
              className="min-h-[44px] sm:min-h-0 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine flex items-center gap-1.5"
            >
              <span>Lihat di Direktori Lengkap Program Kerja</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {projects.map((proj) => {
              const comp = store.compartments.find((c) => c.id === proj.compartment_id);
              const visual = getProjectVisual(proj.id);
              const coverSrc = (proj as typeof proj & { cover_url?: string }).cover_url || proj.logo_url || visual.image;
              const isFallbackLogo = coverSrc.includes("logo_hipmi.png");

              return (
                <div
                  key={proj.id}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover transition-all duration-300"
                >
                  {/* Image Cover */}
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
                      sizes="(max-width: 768px) 100vw, 33vw"
                    />
                    {!isFallbackLogo && (
                      <div className="absolute inset-0 bg-gradient-to-t from-wine-950/80 via-transparent to-transparent" />
                    )}
                    
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-ui font-bold uppercase bg-brand-deep-wine/85 text-white border border-white/20">
                        {proj.operational_status}
                      </span>
                    </div>

                    <div className={`absolute bottom-3 left-3 text-[11px] font-ui font-semibold ${isFallbackLogo ? "text-brand-burgundy bg-gold-50 border border-gold-300 px-2 py-0.5 rounded-md" : "text-gold-300"}`}>
                      {visual.tag}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-display font-bold text-base text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-1">
                        {proj.name}
                      </h3>
                      <p className="font-ui text-xs text-neutral-dark line-clamp-2 mt-1">
                        {proj.purpose}
                      </p>
                    </div>

                    <div className="space-y-1 text-xs font-ui text-neutral-dark pt-2 border-t border-neutral-border">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                        <span className="truncate">{proj.main_event_date}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-gold-700 shrink-0" />
                        <span className="truncate">{proj.location}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-neutral-border flex items-center justify-between gap-2">
                      <span className="text-[11px] text-neutral-muted font-ui tabular-nums">
                        {comp?.code}
                      </span>
                      <Link
                        href={`/organisasi/program-kerja/${proj.id}`}
                        className="min-h-[44px] sm:min-h-0 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine flex items-center gap-1"
                      >
                        <span>Detail</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        </section>

      </div>
    </PublicShell>
  );
}
