"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Clock, Eye, MapPin, Ticket, ArrowRight } from "lucide-react";
import { getEventVisual } from "@/lib/ui/visuals";
import { getMultiTierEventPublicSummary } from "@/lib/event-sales-window";
import { formatEventTimeRangeWib } from "@/components/public/public-event-detail-modal";
import type { AppEvent, EventTicketType } from "@/types/domain";

interface PublicEventCardProps {
  event: AppEvent;
  ticketType?: EventTicketType | null;
  ticketTypes?: EventTicketType[];
  imageSizes: string;
  onOpenDesktopModal: (event: AppEvent) => void;
}

export function PublicEventCard({
  event,
  ticketType = null,
  ticketTypes,
  imageSizes,
  onOpenDesktopModal,
}: PublicEventCardProps) {
  const visual = getEventVisual(event.id);
  const tiers = ticketTypes ?? (ticketType ? [ticketType] : []);
  const summary = getMultiTierEventPublicSummary(
    event,
    tiers,
    Date.now(),
    visual.tag,
    visual.priceDisplay,
  );
  const { availability, badgeText, priceLabel: priceText, ctaPathSuffix } = summary;
  const isFree =
    event.category === "gratis" ||
    (tiers.length > 0 && tiers.every((t) => t.price === 0));

  const dateObj = event.schedule_start ? new Date(event.schedule_start) : null;
  const validDate = dateObj && !Number.isNaN(dateObj.getTime()) ? dateObj : null;
  const dayStr = validDate
    ? validDate.toLocaleDateString("id-ID", { day: "numeric", timeZone: "Asia/Jakarta" })
    : "28";
  const monthStr = validDate
    ? validDate
        .toLocaleDateString("id-ID", { month: "short", timeZone: "Asia/Jakarta" })
        .toUpperCase()
    : "NOV";
  const yearStr = validDate
    ? validDate.toLocaleDateString("id-ID", { year: "numeric", timeZone: "Asia/Jakarta" })
    : "2026";
  const timeRangeStr = formatEventTimeRangeWib(
    event.schedule_start,
    event.schedule_end,
  );

  const handleResponsiveDetail = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1024px)").matches
    ) {
      e.preventDefault();
      onOpenDesktopModal(event);
    }
  };

  return (
    <div className="rounded-xl sm:rounded-2xl bg-surface-white border border-gold-400/40 hover:border-gold-400 shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col justify-between overflow-hidden group hover:-translate-y-1 relative min-w-0">
      {/* 1. Top Poster Header */}
      <div className="relative h-28 sm:h-36 w-full overflow-hidden bg-wine-950/20 shrink-0">
        <Image
          src={event.poster_url || visual.image}
          alt={event.title}
          fill
          unoptimized
          sizes={imageSizes}
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/30" />

        {/* Floating Top Badges (stacked cleanly on narrow 2-col mobile) */}
        <div className="absolute top-2 inset-x-2 sm:top-2.5 sm:inset-x-2.5 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg bg-surface-white/95 shadow-sm border border-gold-400/50 flex items-center gap-1 max-w-full">
            <span className="font-display font-black text-[11px] sm:text-sm text-brand-burgundy leading-none tabular-nums whitespace-nowrap">
              {dayStr} {monthStr}
            </span>
            <span className="hidden sm:inline font-ui tabular-nums text-[11px] text-neutral-dark">
              {yearStr}
            </span>
          </div>

          <span
            className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[11px] font-ui font-bold uppercase tracking-wide shadow-sm border whitespace-nowrap ${
              availability.isComingSoon
                ? "bg-amber-900/95 text-amber-100 border-amber-300/60"
                : availability.isClosed
                  ? "bg-neutral-900/95 text-neutral-100 border-neutral-400/40"
                  : availability.isSoldOut
                    ? "bg-rose-950/95 text-rose-100 border-rose-400/40"
                    : isFree
                      ? "bg-emerald-900/95 text-emerald-100 border-emerald-400/40"
                      : "bg-wine-950/95 text-gold-200 border-gold-400/50"
            }`}
          >
            {availability.topBadgeLabel}
          </span>
        </div>

        {/* Floating Ticket Type Badge (Bottom-Left) */}
        <span className="absolute bottom-2 left-2 sm:left-2.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-brand-dark-wine/95 border border-brand-antique-gold/45 text-[11px] font-bold text-brand-antique-gold truncate max-w-[calc(100%-16px)]">
          {badgeText}
        </span>
      </div>

      {/* 2. Perforated Ticket Notches Divider */}
      <div className="relative border-b border-dashed border-wine-950/20 bg-surface-ivory/40">
        <div className="absolute -left-1.5 -top-1.5 w-3 h-3 rounded-full bg-surface-warm-white border-r border-gold-400/40" />
        <div className="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-full bg-surface-warm-white border-l border-gold-400/40" />
      </div>

      {/* 3. Ticket Body */}
      <div className="p-2.5 sm:p-4 space-y-1.5 sm:space-y-2.5 flex-1 flex flex-col justify-between min-w-0">
        <Link
          href={`/aktivitas/agenda/${event.id}`}
          onClick={handleResponsiveDetail}
          className="block"
        >
          <h3 className="font-display font-bold text-xs sm:text-base text-wine-950 group-hover:text-brand-burgundy transition-colors leading-snug line-clamp-2">
            {event.title}
          </h3>
        </Link>

        <div className="space-y-1 sm:space-y-1.5 pt-0.5 sm:pt-1 text-[11px] sm:text-xs font-ui text-neutral-dark">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gold-700 shrink-0" />
            <span className="truncate tabular-nums">{timeRangeStr}</span>
          </div>
          <div className="flex items-start gap-1 sm:gap-1.5">
            <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brand-burgundy shrink-0 mt-0.5" />
            <span className="line-clamp-2 leading-snug">{event.location}</span>
          </div>
        </div>
      </div>

      {/* 4. Ticket Footer (Price + 2 Actions: Detail & Daftar) */}
      <div className="p-2.5 sm:p-3.5 sm:px-4 bg-surface-warm-white border-t border-neutral-border space-y-2 sm:space-y-2.5">
        <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <span className="text-[11px] font-medium text-neutral-muted">
            Harga Tiket
          </span>
          <span className="text-xs font-ui tabular-nums font-bold text-brand-burgundy truncate max-w-full">
            {priceText}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
          <Link
            href={`/aktivitas/agenda/${event.id}`}
            onClick={handleResponsiveDetail}
            className="min-h-[40px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full bg-surface-white hover:bg-surface-warm-white border border-neutral-border hover:border-brand-burgundy/40 text-wine-950 text-[11px] sm:text-xs font-semibold transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
            <span>Detail</span>
          </Link>

          {!availability.isOpen ? (
            <span
              className={`min-h-[40px] sm:min-h-[44px] inline-flex items-center justify-center px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold ${
                availability.isComingSoon
                  ? "bg-amber-100 text-amber-900 border border-amber-300"
                  : "bg-neutral-200 text-neutral-dark"
              }`}
            >
              {availability.actionButtonLabel}
            </span>
          ) : isFree ? (
            <Link
              href={`/aktivitas/agenda/${event.id}/${ctaPathSuffix}`}
              className="min-h-[40px] sm:min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] sm:text-xs font-semibold shadow-sm transition-colors"
            >
              <span>Daftar</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </Link>
          ) : (
            <Link
              href={`/aktivitas/agenda/${event.id}/${ctaPathSuffix}`}
              className="min-h-[40px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full bg-brand-burgundy hover:bg-wine-950 text-white text-[11px] sm:text-xs font-semibold shadow-sm transition-colors"
            >
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              <span>{summary.isMultiTier ? "Pilih Tiket" : "Daftar"}</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
