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
  Calendar,
  MapPin,
} from "lucide-react";
import { BIDANG_ICONS, getProjectVisual } from "@/lib/ui/visuals";

export default function CompartmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const comp = store.compartments.find((c) => c.id === id);
  const parentField = store.fields.find((f) => f.id === comp?.field_id);
  const projects = store.projects.filter((p) => p.compartment_id === comp?.id);
  const fieldIcon = parentField ? BIDANG_ICONS[parentField.id] : null;

  if (!comp) {
    return (
      <PublicShell>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">Kompartemen Tidak Ditemukan</h1>
          <p className="font-ui text-neutral-dark text-sm">Kompartemen yang Anda cari tidak tersedia dalam direktori.</p>
          <Link
            href="/organisasi/kompartemen"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-ui font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Kompartemen</span>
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
            href="/organisasi/kompartemen"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 sm:py-1.5 rounded-full bg-surface-card hover:bg-gold-50 text-xs font-ui text-neutral-dark hover:text-brand-burgundy border border-neutral-border transition-colors shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Daftar Kompartemen</span>
          </Link>
        </div>

        {/* HEADER PROFILE BANNER */}
        <div className="overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
            
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-surface-warm-white border border-gold-300 flex items-center justify-center font-ui tabular-nums font-bold text-brand-burgundy text-base sm:text-lg shrink-0 shadow-sm">
                {comp.code}
              </span>

              <div className="space-y-1 min-w-0">
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-ui font-bold tracking-wide bg-gold-50 text-brand-burgundy border border-gold-300">
                  KOMPARTEMEN PELAKSANA
                </span>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950">
                  {comp.name}
                </h1>
              </div>
            </div>

            {/* Parent Field Pill */}
            {parentField && (
              <Link
                href={`/organisasi/bidang/${parentField.id}`}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-ivory hover:bg-gold-50 border border-neutral-border text-xs font-ui font-medium text-wine-950 transition-all shadow-sm group shrink-0"
              >
                {fieldIcon && (
                  <span className="relative w-4 h-4 shrink-0">
                    <Image src={fieldIcon} alt="" fill className="object-contain" />
                  </span>
                )}
                <span>Di Bawah Induk: <strong>{parentField.code} ({parentField.name.replace(/Bidang \d+:\s*/, "")})</strong></span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </Link>
            )}
          </div>

          <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed font-ui pt-3 border-t border-neutral-border">
            {comp.description}
          </p>

          {/* Quick Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-2 text-xs font-ui">
            <div className="p-3.5 sm:p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-1">
              <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                Kepala Kompartemen (Kakom):
              </span>
              <strong className="text-wine-950 text-sm font-display block">
                {comp.leader_name}
              </strong>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-1">
              <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                Induk Koordinasi:
              </span>
              <strong className="text-brand-burgundy text-sm block truncate">
                {parentField?.name || "Bidang Induk"}
              </strong>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-1">
              <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                Amanah Program:
              </span>
              <strong className="text-status-success text-sm block tabular-nums">
                {projects.length} Program Kerja Aktif
              </strong>
            </div>
          </div>
        </div>

        {/* ==================== PROJECTS UNDER COMPARTMENT ==================== */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
                Aksi Nyata
              </span>
              <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-wine-950 mt-2">
                Program Kerja Kompartemen ({projects.length})
              </h2>
            </div>

            <Link
              href="/organisasi/program-kerja"
              className="min-h-[44px] sm:min-h-0 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine flex items-center gap-1.5"
            >
              <span>Buka Direktori Lengkap Program Kerja</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {projects.length === 0 ? (
            <div className="p-8 sm:p-12 text-center rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-neutral-dark font-ui text-xs space-y-2">
              <FolderKanban className="w-8 h-8 text-neutral-muted mx-auto opacity-70" />
              <p className="font-medium">Belum ada program kerja yang ditugaskan ke kompartemen ini.</p>
              <p className="text-[11px] text-neutral-muted">Kompartemen ini saat ini memfokuskan kinerjanya pada tata kelola internal dan operasional pendukung.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {projects.map((proj) => {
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

                      {/* Progress bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-ui text-neutral-muted">
                          <span>{visual.progressStage}</span>
                          <span className="tabular-nums font-bold text-brand-burgundy">{visual.progress}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-wine-950/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-brand-burgundy to-gold-500"
                            style={{ width: `${visual.progress}%` }}
                          />
                        </div>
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
                          {comp.code}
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
          )}
        </section>

      </div>
    </PublicShell>
  );
}
