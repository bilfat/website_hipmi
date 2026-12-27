"use client";

import { use } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  MapPin,
  Ticket,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { getEventVisual } from "@/lib/ui/visuals";
import { getMultiTierEventPublicSummary } from "@/lib/event-sales-window";
import { ShareEventIconButton } from "@/components/public/share-event-icon-button";
import {
  formatEventDateWib,
  formatEventTimeRangeWib,
} from "@/components/public/public-event-detail-modal";

export default function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store, isLoading } = useAppData();

  const evt = store.events.find((e) => e.id === id);
  const ticketTypes = store.ticket_types.filter((tt) => tt.event_id === evt?.id);
  const primaryTt = ticketTypes[0] ?? null;
  const visual = getEventVisual(evt?.id || "");
  const isPrivateHidden = evt?.ticket_visibility === "private";

  if (!evt && isLoading) {
    return <BrandLoader message="Memuat detail agenda..." />;
  }

  if (!evt || isPrivateHidden) {
    return (
      <PublicShell>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-wine-950">
            Acara Tidak Ditemukan
          </h1>
          <p className="text-neutral-dark text-xs sm:text-sm">
            Agenda acara yang Anda cari tidak tersedia dalam direktori.
          </p>
          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Kalender Agenda</span>
          </Link>
        </div>
      </PublicShell>
    );
  }

  const eventDateLabel = formatEventDateWib(evt.schedule_start);
  const eventTimeLabel = formatEventTimeRangeWib(
    evt.schedule_start,
    evt.schedule_end,
  );
  const summary = getMultiTierEventPublicSummary(
    evt,
    ticketTypes,
    Date.now(),
    visual.tag,
    visual.priceDisplay,
  );
  const { availability, badgeText, priceLabel: priceDisplay, ctaPathSuffix, isMultiTier } = summary;
  const isFree =
    evt.category === "gratis" ||
    (ticketTypes.length > 0 && ticketTypes.every((t) => t.price === 0));

  return (
    <PublicShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-6 lg:-mt-4">
        {/* Top Utility Row */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-warm-white hover:bg-surface-blush text-xs font-medium text-neutral-dark hover:text-brand-burgundy border border-neutral-border transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Agenda</span>
          </Link>

          <ShareEventIconButton eventId={evt.id} eventTitle={evt.title} />
        </div>

        {/* Single-Viewport 2-Column Editorial Detail on Desktop / Compact Card on Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          {/* Left: Event Poster */}
          <div className="lg:col-span-5 relative aspect-[16/9] max-h-[220px] sm:max-h-[260px] lg:aspect-auto lg:max-h-[470px] lg:min-h-[400px] w-full rounded-xl sm:rounded-2xl overflow-hidden bg-wine-950 border border-neutral-border">
            <Image
              src={evt.poster_url || visual.image}
              alt={evt.title}
              fill
              className="object-cover"
              priority
              sizes="(max-width: 1024px) 100vw, 440px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-wine-950/90 via-wine-950/20 to-transparent" />

            <div className="absolute top-3 left-3 flex items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-ui font-bold uppercase tracking-wider border ${
                  evt.category === "berbayar"
                    ? "bg-amber-800/95 text-white border-amber-300/40"
                    : "bg-emerald-700/95 text-white border-emerald-300/40"
                }`}
              >
                {evt.category}
              </span>
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-brand-dark-wine/95 border border-brand-antique-gold/45 font-ui text-brand-antique-gold text-[11px] font-bold">
                {primaryTt?.name || visual.tag}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-black/70 border border-white/20 font-ui text-white text-[11px] sm:text-xs font-bold tabular-nums">
                {priceDisplay}
              </span>
            </div>
          </div>

          {/* Right: Information + Integrated Ticket CTA */}
          <div className="lg:col-span-7 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border p-4 sm:p-6 flex flex-col justify-between gap-4">
            {/* Title & Description */}
            <div className="space-y-2">
              <span className="text-[11px] font-ui text-neutral-muted block">
                Diselenggarakan oleh:{" "}
                <strong className="text-brand-burgundy">{evt.organizer_unit}</strong>
              </span>
              <h1 className="font-display text-xl sm:text-2xl lg:text-[26px] font-bold text-wine-950 leading-snug tracking-tight">
                {evt.title}
              </h1>
              <p className="text-xs sm:text-[13px] text-neutral-dark leading-relaxed lg:line-clamp-4 pt-1.5 border-t border-neutral-stroke-soft">
                {evt.description}
              </p>
            </div>

            {/* Schedule, Venue & Benefits */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-lg bg-surface-warm-white border border-neutral-stroke-soft space-y-0.5">
                  <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                    Waktu Pelaksanaan
                  </span>
                  <strong className="text-wine-950 text-[11px] sm:text-xs flex items-start gap-1.5 font-ui tabular-nums leading-snug">
                    <Calendar className="w-3.5 h-3.5 text-brand-burgundy shrink-0 mt-0.5" />
                    <span>
                      {eventDateLabel} • {eventTimeLabel}
                    </span>
                  </strong>
                </div>

                <div className="p-3 rounded-lg bg-surface-warm-white border border-neutral-stroke-soft space-y-0.5">
                  <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                    Tempat / Venue
                  </span>
                  <strong className="text-wine-950 text-[11px] sm:text-xs flex items-start gap-1.5 leading-snug">
                    <MapPin className="w-3.5 h-3.5 text-brand-muted-copper shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{evt.location}</span>
                  </strong>
                </div>
              </div>

              {Array.isArray(evt.benefits) && evt.benefits.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold block">
                    Benefit Peserta
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {evt.benefits.map((b, idx) => (
                      <span
                        key={`${b}-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-status-success-surface border border-emerald-200 text-emerald-900 text-[11px] font-medium"
                      >
                        <CheckCircle2 className="w-3 h-3 text-status-success shrink-0" />
                        <span>{b}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Integrated Ticket & Primary Action Bar */}
            <div className="pt-3 border-t border-neutral-stroke-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center justify-between sm:justify-start gap-2.5 flex-wrap">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] sm:text-xs font-semibold text-wine-950">
                      {badgeText}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-ui text-[11px] font-bold ${
                        availability.isComingSoon
                          ? "bg-amber-100 text-amber-900"
                          : availability.isClosed
                            ? "bg-neutral-200 text-neutral-dark"
                            : availability.isSoldOut
                              ? "bg-status-error-surface text-status-error"
                              : "bg-status-success-surface text-emerald-800"
                      }`}
                    >
                      {availability.statusPillLabel}
                    </span>
                  </div>
                  <span className="text-[11px] text-status-success font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>{isFree ? "Terbit Instan" : "QRIS Resmi"}</span>
                  </span>
                </div>

                <span className="font-ui font-bold text-wine-950 text-sm sm:text-base tabular-nums sm:pl-2.5 sm:border-l sm:border-neutral-stroke-soft">
                  {priceDisplay}
                </span>
              </div>

              {!availability.isOpen ? (
                <span
                  className={`w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-full text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                    availability.isComingSoon
                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                      : "bg-neutral-200 text-neutral-dark"
                  }`}
                >
                  {availability.actionButtonLabel}
                </span>
              ) : (
                <Link
                  href={`/aktivitas/agenda/${evt.id}/${ctaPathSuffix}`}
                  className={`w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-full text-white text-xs sm:text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 ${
                    isFree
                      ? "bg-emerald-700 hover:bg-emerald-800"
                      : "bg-brand-burgundy hover:bg-brand-dark-wine"
                  }`}
                >
                  {isMultiTier ? (
                    <>
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Pilih Kategori Tiket</span>
                    </>
                  ) : isFree ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Daftar Gratis</span>
                    </>
                  ) : (
                    <>
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Beli / Pesan Tiket</span>
                    </>
                  )}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
