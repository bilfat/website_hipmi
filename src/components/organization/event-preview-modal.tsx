"use client";

import { useState } from "react";
import Link from "next/link";
import { EditorialModal } from "@/components/ui/editorial-modal";
import type { AppEvent, EventTicketType } from "@/types/domain";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Globe,
  Lock,
  MapPin,
  QrCode,
  Ticket,
} from "lucide-react";

interface EventPreviewModalProps {
  event: AppEvent | null;
  ticketType?: EventTicketType | null;
  onClose: () => void;
  onEdit?: () => void;
}

export function EventPreviewModal({
  event,
  ticketType = null,
  onClose,
  onEdit,
}: EventPreviewModalProps) {
  const [copiedInvite, setCopiedInvite] = useState(false);

  if (!event) return null;

  const totalQuota = ticketType?.quota_total ?? 0;
  const remainingQuota = ticketType
    ? Math.max(0, ticketType.quota_total - ticketType.quota_sold - ticketType.quota_reserved)
    : 0;

  const startDate = new Date(event.schedule_start);
  const endDate = event.schedule_end ? new Date(event.schedule_end) : null;
  const dateLabel = Number.isNaN(startDate.getTime())
    ? "-"
    : startDate.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });
  const timeLabel = Number.isNaN(startDate.getTime())
    ? "-"
    : `${startDate.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
        hour12: false,
      })}${
        endDate && !Number.isNaN(endDate.getTime()) && endDate > startDate
          ? ` - ${endDate.toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Asia/Jakarta",
              hour12: false,
            })}`
          : ""
      } WIB`;

  const invitePath = event.invite_token ? `/invite/${event.invite_token}` : null;
  const fullInviteUrl =
    invitePath && typeof window !== "undefined"
      ? `${window.location.origin}${invitePath}`
      : invitePath;

  return (
    <EditorialModal
      isOpen={Boolean(event)}
      onClose={onClose}
      badge={event.organizer_unit}
      title={event.title}
      subtitle="Detail lengkap informasi event, kuota tiket, akses undangan, dan fasilitas peserta."
      maxWidth="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex flex-wrap items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit();
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950 cursor-pointer"
              >
                Edit Event
              </button>
            )}
            <Link
              href={`/organization/events/${event.id}/scanner`}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan Kehadiran</span>
            </Link>
            <Link
              href={`/organization/events/${event.id}`}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Database Tiket</span>
            </Link>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-1.5 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {event.poster_url && (
          <div className="w-full h-52 rounded-2xl overflow-hidden border border-[#E9E1DC] bg-[#FCF8F6]">
            <img
              src={event.poster_url}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-brand-burgundy font-bold uppercase tracking-wider text-[10px] inline-flex items-center gap-1">
            <Ticket className="w-3 h-3" />
            {ticketType?.name || "Tiket Reguler"}
          </span>
          <span className="px-3 py-1 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] font-mono font-bold text-wine-950 text-[10px]">
            {ticketType && ticketType.price > 0
              ? `Rp ${ticketType.price.toLocaleString("id-ID")}`
              : "GRATIS"}
          </span>
          <span
            className={`px-3 py-1 rounded-full border font-semibold text-[10px] inline-flex items-center gap-1 ${
              event.ticket_visibility === "private"
                ? "bg-amber-50 border-amber-200 text-amber-800"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            {event.ticket_visibility === "private" ? (
              <Lock className="w-3 h-3" />
            ) : (
              <Globe className="w-3 h-3" />
            )}
            {event.ticket_visibility === "private" ? "Private Invite" : "Public"}
          </span>
          <span
            className={`px-3 py-1 rounded-full border font-semibold text-[10px] ${
              event.status === "published"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-neutral-100 border-neutral-200 text-neutral-700"
            }`}
          >
            {event.status === "published" ? "Tayang di Portal" : "Non-Aktif Tayang"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
          <div className="space-y-0.5">
            <span className="text-[10px] font-mono uppercase text-neutral-light flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Tanggal
            </span>
            <strong className="text-wine-950 block">{dateLabel}</strong>
          </div>
          <div className="space-y-0.5">
            <span className="text-[10px] font-mono uppercase text-neutral-light flex items-center gap-1">
              <Clock className="w-3 h-3" /> Waktu
            </span>
            <strong className="text-wine-950 block">{timeLabel}</strong>
          </div>
          <div className="space-y-0.5">
            <span className="text-[10px] font-mono uppercase text-neutral-light flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Lokasi
            </span>
            <strong className="text-wine-950 block">{event.location}</strong>
          </div>
        </div>

        {ticketType && (
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-2xl bg-white border border-[#E9E1DC]">
              <span className="text-[10px] font-mono uppercase text-neutral-light block">
                Kuota Total
              </span>
              <strong className="font-mono text-base text-wine-950">
                {totalQuota}
              </strong>
            </div>
            <div className="p-3 rounded-2xl bg-white border border-[#E9E1DC]">
              <span className="text-[10px] font-mono uppercase text-neutral-light block">
                Terjual / Dipesan
              </span>
              <strong className="font-mono text-base text-brand-burgundy">
                {ticketType.quota_sold + ticketType.quota_reserved}
              </strong>
            </div>
            <div className="p-3 rounded-2xl bg-white border border-[#E9E1DC]">
              <span className="text-[10px] font-mono uppercase text-neutral-light block">
                Sisa Kuota
              </span>
              <strong className="font-mono text-base text-emerald-700">
                {remainingQuota}
              </strong>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <span className="font-semibold text-wine-950 block">Deskripsi Event</span>
          <p className="text-neutral-dark leading-relaxed whitespace-pre-line">
            {event.description}
          </p>
        </div>

        {Array.isArray(event.benefits) && event.benefits.length > 0 && (
          <div className="space-y-1.5">
            <span className="font-semibold text-wine-950 block">Benefit Peserta</span>
            <div className="flex flex-wrap gap-2">
              {event.benefits.map((b, idx) => (
                <span
                  key={`${b}-${idx}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-medium"
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{b}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {event.whatsapp_group_url && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
            <span className="text-emerald-900 font-medium truncate">
              Grup WhatsApp: {event.whatsapp_group_url}
            </span>
            <a
              href={event.whatsapp_group_url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1 rounded-full bg-emerald-700 text-white font-semibold shrink-0"
            >
              Buka WA
            </a>
          </div>
        )}

        {event.ticket_visibility === "private" && fullInviteUrl && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase font-bold text-amber-900 block">
                Tautan Undangan Private
              </span>
              <span className="font-mono text-[11px] text-wine-950 truncate block">
                {fullInviteUrl}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(fullInviteUrl);
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2000);
              }}
              className="px-3 py-1.5 rounded-full bg-white border border-amber-300 text-amber-900 font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedInvite ? "Tersalin" : "Salin"}</span>
            </button>
          </div>
        )}

        {(event.qris_image_url || event.qris_demo_image) && (
          <div className="space-y-1.5">
            <span className="font-semibold text-wine-950 block">
              QRIS Pembayaran Event
            </span>
            <img
              src={event.qris_image_url || event.qris_demo_image}
              alt={`QRIS ${event.title}`}
              className="w-32 h-32 object-contain rounded-xl border border-[#E9E1DC] bg-white p-1.5"
            />
          </div>
        )}
      </div>
    </EditorialModal>
  );
}
