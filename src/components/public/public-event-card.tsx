"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Clock, Eye, MapPin, Ticket, ArrowRight } from "lucide-react";
import { getEventVisual } from "@/lib/ui/visuals";
import { formatEventTimeRangeWib } from "@/components/public/public-event-detail-modal";
import type { AppEvent, EventTicketType } from "@/types/domain";

interface PublicEventCardProps {
  event: AppEvent;
  ticketType?: EventTicketType | null;
  imageSizes: string;
  onOpenDesktopModal: (event: AppEvent) => void;
}

export function PublicEventCard({
  event,
  ticketType = null,
  imageSizes,
  onOpenDesktopModal,
}: PublicEventCardProps) {
  const visual = getEventVisual(event.id);
  const isFree = event.category === "gratis" || ticketType?.price === 0;
  const badgeText = ticketType?.name || visual.tag;
  const priceText = isFree
    ? "GRATIS"
    : ticketType?.price && ticketType.price > 0
      ? `Rp ${ticketType.price.toLocaleString("id-ID")}`
      : visual.priceDisplay;
  const isSoldOut = ticketType
    ? Math.max(
        0,
        ticketType.quota_total - ticketType.quota_reserved - ticketType.quota_sold,
      ) === 0
    : false;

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
    <div className="rounded-xl sm:rounded-3xl bg-white border border-gold-400/40 hover:border-gold-400 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden group hover:-translate-y-1 relative">
      {/* 1. Top Poster Header */}
      <div className="relative h-40 sm:h-36 w-full overflow-hidden bg-wine-950/20 shrink-0">
        <Image
          src={event.poster_url || visual.image}
          alt={event.title}
          fill
          unoptimized
          sizes={imageSizes}
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/30" />

        {/* Floating Date Badge (Top-Left) */}
        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-white/95 sm:backdrop-blur-md shadow-xs border border-gold-400/50 flex items-center gap-1">
          <span className="font-serif font-black text-xs sm:text-sm text-brand-burgundy leading-none">
            {dayStr} {monthStr}
          </span>
          <span className="font-mono text-[11px] text-neutral-dark">
            {yearStr}
          </span>
        </div>

        {/* Floating Category Badge (Top-Right) */}
        <span
          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider sm:backdrop-blur-md shadow-xs border ${
            isFree
              ? "bg-emerald-900/90 text-emerald-200 border-emerald-400/40"
              : "bg-wine-950/90 text-gold-200 border-gold-400/50"
          }`}
        >
          {isFree ? "GRATIS" : "TERBUKA"}
        </span>

        {/* Floating Ticket Type Badge (Bottom-Left) */}
        <span className="absolute bottom-2 left-2.5 px-2.5 py-0.5 rounded-full bg-[#3D0F16]/95 border border-[#E8B577]/45 sm:backdrop-blur-xs text-[10px] font-bold text-[#E8B577] truncate max-w-[90%]">
          {badgeText}
        </span>
      </div>

      {/* 2. Perforated Ticket Notches Divider */}
      <div className="relative border-b border-dashed border-wine-950/20 bg-surface-ivory/40">
        <div className="absolute -left-1.5 -top-1.5 w-3 h-3 rounded-full bg-[#FAF5F2] border-r border-gold-400/40" />
        <div className="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-full bg-[#FAF5F2] border-l border-gold-400/40" />
      </div>

      {/* 3. Ticket Body */}
      <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
        <Link
          href={`/aktivitas/agenda/${event.id}`}
          onClick={handleResponsiveDetail}
          className="block"
        >
          <h3 className="font-serif font-bold text-base text-wine-950 group-hover:text-brand-burgundy transition-colors leading-snug line-clamp-2">
            {event.title}
          </h3>
        </Link>

        <div className="space-y-1.5 pt-1 text-xs font-ui text-neutral-dark">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-gold-600 shrink-0" />
            <span className="truncate">{timeRangeStr}</span>
          </div>
          <div className="flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-brand-burgundy shrink-0 mt-0.5" />
            <span className="line-clamp-2 leading-snug">{event.location}</span>
          </div>
        </div>
      </div>

      {/* 4. Ticket Footer (Price + 2 Actions: Detail & Daftar) */}
      <div className="p-3.5 sm:px-4 bg-surface-warm-white border-t border-wine-950/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#6B5B5E]">
            Harga Tiket
          </span>
          <span className="text-xs font-mono font-bold text-brand-burgundy truncate">
            {priceText}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link
            href={`/aktivitas/agenda/${event.id}`}
            onClick={handleResponsiveDetail}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#FCF8F6] border border-[#E2D5CE] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
            <span>Detail</span>
          </Link>

          {isSoldOut ? (
            <span className="min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 rounded-full bg-neutral-200 text-neutral-700 text-xs font-semibold">
              Tiket Habis
            </span>
          ) : isFree ? (
            <Link
              href={`/aktivitas/agenda/${event.id}/daftar`}
              className="min-h-[38px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <span>Daftar</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </Link>
          ) : (
            <Link
              href={`/aktivitas/agenda/${event.id}/daftar`}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-burgundy hover:bg-wine-950 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              <span>Daftar</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
