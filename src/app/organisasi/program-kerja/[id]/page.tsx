"use client";

import { use } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Ticket,
  TrendingUp,
  Clock,
} from "lucide-react";
import { getProjectVisual, BIDANG_ICONS } from "@/lib/ui/visuals";

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const proj = store.projects.find((p) => p.id === id);
  const comp = store.compartments.find((c) => c.id === proj?.compartment_id);
  const field = store.fields.find((f) => f.id === proj?.field_id);
  const linkedEvent = store.events.find((e) => e.project_id === proj?.id);
  const visual = getProjectVisual(proj?.id || "");
  const fieldIcon = field ? BIDANG_ICONS[field.id] : null;

  if (!proj) {
    return (
      <PublicShell>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">Program Kerja Tidak Ditemukan</h1>
          <p className="font-ui text-neutral-dark text-sm">Program kerja yang Anda cari tidak tersedia dalam direktori.</p>
          <Link
            href="/organisasi/program-kerja"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-ui font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Direktori Proker</span>
          </Link>
        </div>
      </PublicShell>
    );
  }

  const coverSrc = (proj as typeof proj & { cover_url?: string }).cover_url || proj.logo_url || visual.image;
  const isFallbackLogo = coverSrc.includes("logo_hipmi.png");

  const statusConfig: Record<string, { label: string; badgeClass: string; dot: boolean }> = {
    ongoing: {
      label: "Sedang Berjalan",
      badgeClass: "bg-status-success text-white border-status-success/40",
      dot: true,
    },
    planned: {
      label: "Direncanakan",
      badgeClass: "bg-amber-800 text-white border-amber-700/40",
      dot: false,
    },
    completed: {
      label: "Selesai Dilaksanakan",
      badgeClass: "bg-status-info text-white border-status-info/40",
      dot: false,
    },
    post_event: {
      label: "Selesai Dilaksanakan",
      badgeClass: "bg-status-info text-white border-status-info/40",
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
    <PublicShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10 pb-16">
        
        {/* Breadcrumb */}
        <div className="pt-2">
          <Link
            href="/organisasi/program-kerja"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 sm:py-1.5 rounded-full bg-surface-card hover:bg-gold-50 text-xs font-ui text-neutral-dark hover:text-brand-burgundy border border-neutral-border transition-colors shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Direktori Program Kerja</span>
          </Link>
        </div>

        {/* HERO BANNER PROFILE */}
        <div className="overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card">
          {/* Cover Photo */}
          <div className={`relative aspect-[16/9] sm:aspect-[24/9] w-full overflow-hidden ${isFallbackLogo ? "bg-surface-warm-white border-b border-neutral-border" : "bg-neutral-900"}`}>
            <Image
              src={coverSrc}
              alt={proj.name}
              fill
              className={isFallbackLogo ? "object-contain p-6" : "object-cover"}
              priority
              sizes="(max-width: 1200px) 100vw, 1200px"
            />
            {!isFallbackLogo && (
              <div className="absolute inset-0 bg-gradient-to-t from-wine-950 via-wine-950/40 to-transparent" />
            )}

            {/* Overlays on Banner */}
            <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-ui font-bold uppercase tracking-wide border ${activeStatus.badgeClass}`}
              >
                {activeStatus.dot && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse motion-reduce:animate-none" />
                )}
                <span>{activeStatus.label}</span>
              </span>

              {field && (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-brand-deep-wine/85 text-gold-200 border border-brand-antique-gold/30 text-[11px] font-ui font-bold">
                  {fieldIcon && (
                    <span className="relative w-3.5 h-3.5 shrink-0">
                      <Image src={fieldIcon} alt="" fill className="object-contain" />
                    </span>
                  )}
                  <span className="sm:hidden">{field.code}</span>
                  <span className="hidden sm:inline">{field.name}</span>
                </span>
              )}
            </div>

            <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/95">
              <span className="px-2.5 sm:px-3 py-1 rounded-lg bg-brand-deep-wine/85 border border-white/20 font-ui text-gold-200 font-semibold">
                {visual.tag}
              </span>
              {comp && (
                <span className="px-2.5 sm:px-3 py-1 rounded-lg bg-brand-deep-wine/85 border border-white/20 text-white font-ui tabular-nums">
                  {comp.name} ({comp.code})
                </span>
              )}
            </div>
          </div>

          {/* Header Info */}
          <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2">
                <span className="text-[11px] uppercase font-ui tabular-nums font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300 inline-block">
                  ARTHAKARSA 2026/2027
                </span>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950">
                  {proj.name}
                </h1>
              </div>

              {linkedEvent && (
                <Link
                  href={`/aktivitas/agenda/${linkedEvent.id}/tiket`}
                  className="min-h-[44px] px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-ui font-semibold shadow-card transition-all inline-flex items-center justify-center gap-2 shrink-0 self-start lg:self-auto"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Pesan Tiket Terkait</span>
                </Link>
              )}
            </div>

            <p className="font-ui text-sm text-neutral-dark leading-relaxed">
              {proj.purpose}
            </p>

            {/* Execution Progress Bar */}
            <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-ui">
                <span className="text-neutral-dark font-medium flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-brand-burgundy shrink-0" />
                  Tahap Saat Ini: <strong className="text-wine-950">{visual.progressStage}</strong>
                </span>
                <span className="tabular-nums font-bold text-brand-burgundy text-sm">{visual.progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-wine-950/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-burgundy to-gold-500 transition-all duration-1000"
                  style={{ width: `${visual.progress}%` }}
                />
              </div>
            </div>

            {/* Key Schedule and Venue Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-2 text-xs font-ui">
              <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-1">
                <span className="text-neutral-muted block uppercase text-[11px]">Tanggal Utama:</span>
                {proj.hide_main_event_date_public ? (
                  <span className="font-bold text-gold-700 bg-gold-100 px-2 py-0.5 rounded inline-block text-xs">
                    Jadwal Segera Diumumkan
                  </span>
                ) : (
                  <strong className="text-wine-950 text-sm flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-4 h-4 text-brand-burgundy shrink-0" />
                    <span>{proj.main_event_date}</span>
                  </strong>
                )}
              </div>

              <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-1">
                <span className="text-neutral-muted block uppercase text-[11px]">Lokasi Pelaksanaan:</span>
                <strong className="text-wine-950 text-sm flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-gold-700 shrink-0" />
                  <span className="truncate">{proj.location}</span>
                </strong>
              </div>

              <div className="p-4 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-1">
                <span className="text-neutral-muted block uppercase text-[11px]">Rentang Periode:</span>
                <strong className="text-wine-950 text-sm tabular-nums flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-neutral-muted shrink-0" />
                  <span>{proj.start_date} s/d {proj.target_date}</span>
                </strong>
              </div>
            </div>

          </div>
        </div>

        {/* DETAILED DESCRIPTION */}
        <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-3 shadow-card">
          <h2 className="font-display font-bold text-xl text-wine-950">
            Deskripsi Lengkap Program
          </h2>
          <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed font-ui">
            {proj.description || proj.purpose}
          </p>
        </div>

        {/* PROGRESS NOTES HISTORY */}
        {Boolean(proj.progress_notes && proj.progress_notes.length > 0) && (
          <div className="space-y-4">
            <h2 className="font-display font-bold text-xl text-wine-950">
              Catatan Progres &amp; Tahapan Pelaksanaan
            </h2>

            <div className="space-y-4">
              {proj.progress_notes?.map((pn) => (
                <div
                  key={pn.id}
                  className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-3 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display font-bold text-base text-wine-950">
                      {pn.stage}
                    </span>
                    <span className="text-xs text-neutral-muted font-ui tabular-nums">
                      {new Date(pn.created_at).toLocaleDateString("id-ID")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 text-xs font-ui pt-2">
                    <div className="p-3.5 rounded-xl bg-surface-ivory border border-neutral-border">
                      <strong className="text-status-success block mb-1">Capaian:</strong>
                      <p className="text-neutral-dark">{pn.achievements}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-surface-ivory border border-neutral-border">
                      <strong className="text-amber-800 block mb-1">Kendala:</strong>
                      <p className="text-neutral-dark">{pn.obstacles}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-surface-ivory border border-neutral-border">
                      <strong className="text-brand-burgundy block mb-1">Rencana Lanjutan:</strong>
                      <p className="text-neutral-dark">{pn.plans}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </PublicShell>
  );
}
