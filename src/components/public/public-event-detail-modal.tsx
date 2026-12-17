"use client";

import Link from "next/link";
import Image from "next/image";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { ShareEventIconButton } from "@/components/public/share-event-icon-button";
import { getEventVisual } from "@/lib/ui/visuals";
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
  const isSoldOut = ticketType
    ? Math.max(
        0,
        ticketType.quota_total - ticketType.quota_reserved - ticketType.quota_sold,
      ) === 0
    : false;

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
            className="min-h-[40px] px-4 py-2 rounded-full border border-[#E9E1DC] bg-white hover:bg-[#FCF8F6] text-xs font-semibold text-wine-950 cursor-pointer"
          >
            Tutup
          </button>
          <ShareEventIconButton eventId={event.id} eventTitle={event.title} />
          <Link
            href={`/aktivitas/agenda/${event.id}`}
            onClick={onClose}
            className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full border border-[#E9E1DC] bg-white hover:bg-[#FCF8F6] text-xs font-semibold text-brand-burgundy"
          >
            Halaman Penuh
          </Link>
          {isSoldOut ? (
            <span className="min-h-[40px] inline-flex items-center px-5 py-2 rounded-full bg-neutral-200 text-neutral-600 text-xs font-semibold">
              Tiket Habis
            </span>
          ) : (
            <Link
              href={`/aktivitas/agenda/${event.id}/daftar`}
              onClick={onClose}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-white text-xs font-semibold shadow-sm transition-colors ${
                isFree
                  ? "bg-emerald-700 hover:bg-emerald-800"
                  : "bg-brand-burgundy hover:bg-brand-darkWine"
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
      <div className="space-y-4 text-xs">
        {/* Poster Banner */}
        <div className="relative aspect-[21/9] w-full rounded-2xl overflow-hidden bg-wine-950/15 border border-[#E9E1DC]">
          <Image
            src={event.poster_url || visual.image}
            alt={event.title}
            fill
            unoptimized
            sizes="(max-width: 1024px) 100vw, 720px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-wine-950/85 via-wine-950/20 to-transparent" />
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-[#3D0F16]/95 border border-[#E8B577]/50 text-[#E8B577] font-mono text-[11px] font-bold">
              {badgeText}
            </span>
            <span className="px-3 py-1 rounded-lg bg-black/65 border border-white/20 text-white font-mono text-xs font-bold">
              {priceText}
            </span>
          </div>
        </div>

        {/* Description */}
        <p className="text-sm text-neutral-dark leading-relaxed">
          {event.description}
        </p>

        {/* Schedule & Venue */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-1">
            <span className="text-[10px] font-mono uppercase text-[#6B5B5E] block">
              Waktu Pelaksanaan
            </span>
            <strong className="text-wine-950 flex items-start gap-2 leading-snug">
              <Calendar className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
              <span>
                {formatEventDateWib(event.schedule_start)} •{" "}
                {formatEventTimeRangeWib(event.schedule_start, event.schedule_end)}
              </span>
            </strong>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-1">
            <span className="text-[10px] font-mono uppercase text-[#6B5B5E] block">
              Tempat / Venue
            </span>
            <strong className="text-wine-950 flex items-start gap-2 leading-snug">
              <MapPin className="w-4 h-4 text-[#8C563E] shrink-0 mt-0.5" />
              <span>{event.location}</span>
            </strong>
          </div>
        </div>

        {/* Participant Benefits */}
        {Array.isArray(event.benefits) && event.benefits.length > 0 && (
          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-brand-burgundy font-bold block">
              Benefit Peserta
            </span>
            <div className="flex flex-wrap gap-2">
              {event.benefits.map((b, idx) => (
                <span
                  key={`${b}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{b}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Ticket Summary Card (No Remaining Quota Numbers) */}
        {ticketType && (
          <div className="p-4 rounded-2xl bg-white border border-[#E6DCD6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 font-semibold text-brand-burgundy">
                  {ticketType.name}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                    isSoldOut
                      ? "bg-rose-100 text-rose-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {isSoldOut ? "Tiket Habis" : "Tersedia"}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isFree ? "Terbit Instan" : "QRIS Resmi"}</span>
                </span>
              </div>
              {ticketType.description && (
                <p className="text-xs text-neutral-dark leading-relaxed">
                  {ticketType.description}
                </p>
              )}
            </div>

            <div className="font-mono font-bold text-base text-wine-950 shrink-0">
              {priceText}
            </div>
          </div>
        )}
      </div>
    </EditorialModal>
  );
}
