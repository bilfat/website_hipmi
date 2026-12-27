"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { BrandLoader } from "@/components/ui/brand-loader";
import { apiFetch } from "@/lib/client/api";
import {
  getEventPublicAvailability,
  getMultiTierEventPublicSummary,
} from "@/lib/event-sales-window";
import type { TicketSalesPhase } from "@/types/domain";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Ticket,
} from "lucide-react";

interface InviteTicketType {
  id: string;
  name: string;
  description: string;
  price: number;
  quota_total: number;
  quota_reserved: number;
  quota_sold: number;
  sales_phase?: TicketSalesPhase;
  status: string;
}

interface InviteEventDetail {
  id: string;
  title: string;
  description: string;
  organizer_unit: string;
  category: "gratis" | "berbayar";
  schedule_start: string;
  schedule_end: string;
  location: string;
  public_terms: string;
  benefits?: string[];
  poster_url?: string | null;
  status: string;
  ticket_visibility: string;
  event_ticket_types?: InviteTicketType[];
}

export default function PrivateInviteEventPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [event, setEvent] = useState<InviteEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ event: InviteEventDetail }>(
          `/api/v1/events/invite/${encodeURIComponent(token)}`,
        );
        if (active) {
          setEvent(res.event);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Tautan undangan private tidak valid atau event sudah ditutup.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <PublicShell>
        <BrandLoader message="Memverifikasi tautan undangan event..." />
      </PublicShell>
    );
  }

  if (!event || errorMsg) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">
            Undangan Event Tidak Tersedia
          </h1>
          <p className="text-xs text-neutral-dark">
            {errorMsg ||
              "Link undangan private ini tidak terdaftar atau acara telah berakhir."}
          </p>
          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Lihat Agenda Publik</span>
          </Link>
        </div>
      </PublicShell>
    );
  }

  const tiers = event.event_ticket_types ?? [];
  const primaryTt = tiers[0] ?? null;
  const summary = getMultiTierEventPublicSummary(event, tiers);
  const { availability, badgeText, priceLabel, ctaPathSuffix, isMultiTier } = summary;
  const isFree =
    event.category === "gratis" ||
    (tiers.length > 0 && tiers.every((t) => t.price === 0));
  const startDate = new Date(event.schedule_start);
  const endDate = event.schedule_end ? new Date(event.schedule_end) : null;

  const dateText = Number.isNaN(startDate.getTime())
    ? "-"
    : startDate.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });
  const timeText = Number.isNaN(startDate.getTime())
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

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-status-warning-surface border border-amber-300 text-amber-900 text-[11px] font-ui font-bold uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5" />
            <span>Undangan Khusus Private Event</span>
          </span>

          <span className="px-3 py-1 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-brand-burgundy text-xs font-bold">
            {badgeText || primaryTt?.name || "Tiket Undangan"}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-floating">
          {event.poster_url && (
            <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full bg-neutral-900 overflow-hidden">
              <Image
                src={event.poster_url}
                alt={event.title}
                fill
                unoptimized
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-wine-950/90 via-wine-950/20 to-transparent" />
            </div>
          )}

          <div className="p-5 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-ui uppercase tracking-wider text-neutral-muted block">
                  Diselenggarakan oleh{" "}
                  <strong className="text-brand-burgundy">
                    {event.organizer_unit}
                  </strong>
                </span>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
                  {event.title}
                </h1>
              </div>

              <div className="sm:text-right shrink-0 space-y-1">
                <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                  Harga Tiket
                </span>
                <strong className="font-display text-2xl font-bold text-brand-burgundy tabular-nums block">
                  {priceLabel}
                </strong>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-ui font-bold ${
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
            </div>

            <p className="text-sm text-neutral-dark leading-relaxed border-t border-neutral-border pt-4">
              {event.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-1">
                <span className="text-[11px] font-ui uppercase text-neutral-muted flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                  Tanggal
                </span>
                <strong className="text-wine-950 block">{dateText}</strong>
              </div>
              <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-1">
                <span className="text-[11px] font-ui uppercase text-neutral-muted flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-brand-burgundy" />
                  Waktu
                </span>
                <strong className="text-wine-950 tabular-nums block">{timeText}</strong>
              </div>
              <div className="p-4 rounded-xl bg-surface-warm-white border border-neutral-border space-y-1">
                <span className="text-[11px] font-ui uppercase text-neutral-muted flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-brand-burgundy" />
                  Lokasi
                </span>
                <strong className="text-wine-950 block">{event.location}</strong>
              </div>
            </div>

            {Array.isArray(event.benefits) && event.benefits.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold block">
                  Benefit Peserta:
                </span>
                <div className="flex flex-wrap gap-2">
                  {event.benefits.map((b, idx) => (
                    <span
                      key={`${b}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-status-success-surface border border-emerald-200 text-emerald-900 text-xs font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-status-success shrink-0" />
                      <span>{b}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {isMultiTier && (
              <div className="space-y-2 border-t border-neutral-border pt-4">
                <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold block">
                  Pilihan Kategori Tiket ({tiers.length}):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {tiers.map((tier) => {
                    const tierAvail = getEventPublicAvailability(event, tier);
                    const tierPriceStr =
                      event.category === "gratis" || tier.price === 0
                        ? "GRATIS"
                        : `Rp ${tier.price.toLocaleString("id-ID")}`;
                    return (
                      <div
                        key={tier.id}
                        className="p-3 rounded-xl bg-surface-warm-white border border-neutral-border flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <strong className="text-xs text-wine-950 block truncate">
                            {tier.name}
                          </strong>
                          <span className="text-xs font-semibold text-brand-burgundy tabular-nums">
                            {tierPriceStr}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-ui font-bold shrink-0 ${
                            tierAvail.isComingSoon
                              ? "bg-amber-100 text-amber-900"
                              : tierAvail.isClosed
                                ? "bg-neutral-200 text-neutral-dark"
                                : tierAvail.isSoldOut
                                  ? "bg-status-error-surface text-status-error"
                                  : "bg-status-success-surface text-emerald-800"
                          }`}
                        >
                          {tierAvail.statusPillLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-neutral-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-neutral-dark">
                <ShieldCheck className="w-4 h-4 text-status-success shrink-0" />
                <span>
                  Terbuka untuk peserta undangan &amp; umum tanpa perlu login.
                </span>
              </div>

              {!availability.isOpen ? (
                <span
                  className={`min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-full text-xs font-semibold text-center ${
                    availability.isComingSoon
                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                      : "bg-neutral-200 text-neutral-dark"
                  }`}
                >
                  {availability.actionButtonLabel}
                </span>
              ) : (
                <Link
                  href={`/aktivitas/agenda/${encodeURIComponent(event.id)}/${ctaPathSuffix}?invite=${encodeURIComponent(token)}`}
                  className="min-h-[44px] px-7 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card-hover inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
                >
                  <Ticket className="w-4 h-4" />
                  <span>
                    {isMultiTier
                      ? "Pilih Kategori Tiket"
                      : isFree
                        ? "Daftar Event Sekarang"
                        : "Pesan Tiket Sekarang"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
