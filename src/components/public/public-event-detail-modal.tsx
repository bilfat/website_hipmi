"use client";

import Link from "next/link";
import Image from "next/image";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { ShareEventIconButton } from "@/components/public/share-event-icon-button";
import { getEventVisual } from "@/lib/ui/visuals";
import { getEventPublicAvailability } from "@/lib/event-sales-window";
import type { AppEvent, EventTicketType } from "@/types/domain";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Ticket,
} from "lucide-react";

export function formatEventDateWib(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export function formatEventTimeRangeWib(
  startIso?: string | null,
  endIso?: string | null,
): string {
  if (!startIso) return "09.00 WIB";
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return "09.00 WIB";
  const fmt = (d: Date) =>
    d.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
      hour12: false,
    });

  const startStr = fmt(start);
  if (endIso) {
    const end = new Date(endIso);
    if (!Number.isNaN(end.getTime()) && end.getTime() > start.getTime()) {
      const endStr = fmt(end);
      if (endStr !== startStr) {
        return `${startStr} – ${endStr} WIB`;
      }
    }
  }
  return `${startStr} WIB`;
}

interface PublicEventDetailModalProps {
  event: AppEvent | null;
  ticketType?: EventTicketType | null;
  onClose: () => void;
}

export function PublicEventDetailModal({
  event,
  ticketType = null,
  onClose,
}: PublicEventDetailModalProps) {
  if (!event) return null;

  const visual = getEventVisual(event.id);
  const isFree = event.category === "gratis" || ticketType?.price === 0;
  const badgeText = ticketType?.name || visual.tag;
  const priceText = isFree
    ? "GRATIS"
    : ticketType?.price && ticketType.price > 0
      ? `Rp ${ticketType.price.toLocaleString("id-ID")}`
      : visual.priceDisplay;
  const availability = getEventPublicAvailability(event, ticketType);

  return (
    <EditorialModal
      isOpen={Boolean(event)}
      onClose={onClose}
      badge={`${isFree ? "Event Gratis" : "Event Berbayar"} • ${badgeText}`}
      title={event.title}
      subtitle={`Diselenggarakan oleh: ${event.organizer_unit || "HIPMI PT Telkom University"}`}
      maxWidth="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-full border border-neutral-border bg-surface-white hover:bg-surface-warm-white text-xs font-semibold text-wine-950 cursor-pointer"
          >
            Tutup
          </button>
          <ShareEventIconButton eventId={event.id} eventTitle={event.title} />
          <Link
            href={`/aktivitas/agenda/${event.id}`}
            onClick={onClose}
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full border border-neutral-border bg-surface-white hover:bg-surface-warm-white text-xs font-semibold text-brand-burgundy"
          >
            Halaman Penuh
          </Link>
          {!availability.isOpen ? (
            <span
              className={`min-h-[44px] inline-flex items-center px-5 py-2 rounded-full text-xs font-semibold ${
                availability.isComingSoon
                  ? "bg-amber-100 text-amber-900 border border-amber-300"
                  : "bg-neutral-200 text-neutral-dark"
              }`}
            >
              {availability.actionButtonLabel}
            </span>
          ) : (
            <Link
              href={`/aktivitas/agenda/${event.id}/daftar`}
              onClick={onClose}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-white text-xs font-semibold shadow-sm transition-colors ${
                isFree
                  ? "bg-emerald-700 hover:bg-emerald-800"
                  : "bg-brand-burgundy hover:bg-brand-dark-wine"
              }`}
            >
              {isFree ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Daftar Gratis Mahasiswa</span>
                </>
              ) : (
                <>
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Beli / Pesan E-Tiket</span>
                </>
              )}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </>
      }
    >
      <div className="space-y-3 text-[11px] sm:text-xs">
        {/* Poster Banner */}
        <div className="relative aspect-[16/9] sm:aspect-[21/9] max-h-[175px] sm:max-h-[210px] w-full rounded-xl overflow-hidden bg-wine-950/15 border border-neutral-border">
          <Image
            src={event.poster_url || visual.image}
            alt={event.title}
            fill
            unoptimized
            sizes="(max-width: 1024px) 100vw, 720px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-wine-950/85 via-wine-950/20 to-transparent" />
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-brand-dark-wine/95 border border-brand-antique-gold/50 text-brand-antique-gold font-ui text-[11px] font-bold">
              {badgeText}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg bg-black/75 border border-white/20 text-white font-ui text-[11px] sm:text-xs font-bold tabular-nums">
              {priceText}
            </span>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs sm:text-[13px] text-neutral-dark leading-relaxed">
          {event.description}
        </p>

        {/* Schedule & Venue */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          <div className="p-3 rounded-lg bg-surface-warm-white border border-neutral-stroke-soft space-y-0.5">
            <span className="text-[11px] font-ui uppercase text-neutral-muted block">
              Waktu Pelaksanaan
            </span>
            <strong className="text-wine-950 text-[11px] sm:text-xs flex items-start gap-1.5 leading-snug tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-brand-burgundy shrink-0 mt-0.5" />
              <span>
                {formatEventDateWib(event.schedule_start)} •{" "}
                {formatEventTimeRangeWib(event.schedule_start, event.schedule_end)}
              </span>
            </strong>
          </div>

          <div className="p-3 rounded-lg bg-surface-warm-white border border-neutral-stroke-soft space-y-0.5">
            <span className="text-[11px] font-ui uppercase text-neutral-muted block">
              Tempat / Venue
            </span>
            <strong className="text-wine-950 text-[11px] sm:text-xs flex items-start gap-1.5 leading-snug">
              <MapPin className="w-3.5 h-3.5 text-brand-muted-copper shrink-0 mt-0.5" />
              <span>{event.location}</span>
            </strong>
          </div>
        </div>

        {/* Participant Benefits */}
        {Array.isArray(event.benefits) && event.benefits.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold block">
              Benefit Peserta
            </span>
            <div className="flex flex-wrap gap-1.5">
              {event.benefits.map((b, idx) => (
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

        {/* Ticket Summary Card (No Remaining Quota Numbers) */}
        {ticketType && (
          <div className="p-3.5 rounded-lg bg-surface-white border border-neutral-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-[11px] font-semibold text-brand-burgundy">
                  {ticketType.name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-ui text-[11px] font-bold uppercase ${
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
                <span className="inline-flex items-center gap-1 text-[11px] text-status-success font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>{isFree ? "Terbit Instan" : "QRIS Resmi"}</span>
                </span>
              </div>
              {ticketType.description && (
                <p className="text-[11px] sm:text-xs text-neutral-dark leading-relaxed">
                  {ticketType.description}
                </p>
              )}
            </div>

            <div className="font-ui font-bold text-sm sm:text-base text-wine-950 shrink-0 tabular-nums">
              {priceText}
            </div>
          </div>
        )}
      </div>
    </EditorialModal>
  );
}
