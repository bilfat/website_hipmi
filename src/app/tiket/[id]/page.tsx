"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  Printer,
  Download,
  Calendar,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";

interface ApiTicketDetail {
  id: string;
  ticket_token: string;
  event_id: string;
  ticket_type_id: string;
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  is_checked_in: boolean;
  status?: string;
  events?: {
    id: string;
    title: string;
    schedule_start: string;
    schedule_end?: string | null;
    location?: string | null;
    cabinets?: { name?: string | null } | Array<{ name?: string | null }> | null;
  } | null;
  event_ticket_types?: { id: string; name?: string | null } | null;
}

export default function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const storeMatch = store.tickets.find((t) => t.id === id || t.ticket_token === id);
  const [apiTicket, setApiTicket] = useState<ApiTicketDetail | null>(null);
  const [loading, setLoading] = useState(!storeMatch);

  useEffect(() => {
    if (storeMatch) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ ticket: ApiTicketDetail }>(
          `/api/v1/ticketing/tickets/${encodeURIComponent(id)}`,
        );
        if (active) setApiTicket(res.ticket);
      } catch {
        if (active) setApiTicket(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, storeMatch]);

  if (loading) {
    return (
      <PublicShell>
        <BrandLoader message="Memuat E-Tiket resmi..." />
      </PublicShell>
    );
  }

  const ticket = apiTicket ?? (storeMatch as ApiTicketDetail | undefined) ?? null;
  const evt = apiTicket?.events ?? store.events.find((e) => e.id === ticket?.event_id);
  const ticketType =
    apiTicket?.event_ticket_types ?? store.ticket_types.find((tt) => tt.id === ticket?.ticket_type_id);
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  const apiCab = Array.isArray(apiTicket?.events?.cabinets)
    ? apiTicket?.events?.cabinets[0]
    : apiTicket?.events?.cabinets;
  const cabinetName = apiCab?.name || activeCab?.name || "HIPMI PT Telkom";

  const token = ticket?.ticket_token || id;
  const encodedToken = encodeURIComponent(token);

  if (!ticket) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">
            E-Tiket Tidak Ditemukan
          </h1>
          <p className="text-xs text-neutral-dark">
            Nomor token atau ID tiket tidak terdaftar atau Anda belum memiliki sesi untuk melihat tiket ini.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/aktivitas/agenda/cek-tiket"
              className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
            >
              Cari &amp; Verifikasi Tiket dengan NIM
            </Link>
          </div>
        </div>
      </PublicShell>
    );
  }

  const startDate = evt?.schedule_start ? new Date(evt.schedule_start) : null;
  const endDate = evt?.schedule_end ? new Date(evt.schedule_end) : null;
  const dayDateStr =
    startDate && !Number.isNaN(startDate.getTime())
      ? startDate.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "Asia/Jakarta",
        })
      : "-";
  const timeStr =
    startDate && !Number.isNaN(startDate.getTime())
      ? `${startDate.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta",
          hour12: false,
        })}${
          endDate && !Number.isNaN(endDate.getTime())
            ? ` - ${endDate.toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Jakarta",
                hour12: false,
              })}`
            : ""
        } WIB`
      : "-";

  const isCancelled = ticket.status === "cancelled";
  const extendedEvent = (evt ?? null) as {
    id?: string;
    title?: string;
    organizer_unit?: string;
    schedule_start?: string;
    schedule_end?: string | null;
    location?: string | null;
    poster_url?: string | null;
    whatsapp_group_url?: string | null;
    cabinet_logo_url?: string | null;
    project_name?: string | null;
    project_logo_url?: string | null;
  } | null;
  const extendedTicket = ticket as {
    order_code?: string | null;
    participant_faculty?: string | null;
    participant_study_program?: string | null;
    checked_in_at?: string | null;
  };
  const checkedInLabel =
    extendedTicket.checked_in_at &&
    !Number.isNaN(new Date(extendedTicket.checked_in_at).getTime())
      ? new Date(extendedTicket.checked_in_at).toLocaleString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta",
          hour12: false,
        }) + " WIB"
      : null;

  const handleDownloadCalendar = () => {
    if (!startDate || Number.isNaN(startDate.getTime())) return;
    const toIcsDate = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const safeEnd =
      endDate && !Number.isNaN(endDate.getTime()) && endDate > startDate
        ? endDate
        : new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//HIPMI PT Telkom//E-Ticket//ID",
      "BEGIN:VEVENT",
      `UID:${ticket.ticket_token}@hipmi-telkom.id`,
      `DTSTAMP:${toIcsDate(new Date())}`,
      `DTSTART:${toIcsDate(startDate)}`,
      `DTEND:${toIcsDate(safeEnd)}`,
      `SUMMARY:${(evt?.title || "Event HIPMI PT Telkom").replace(/\r?\n/g, " ")}`,
      `LOCATION:${(evt?.location || "Universitas Telkom").replace(/\r?\n/g, " ")}`,
      `DESCRIPTION:Kode Tiket: ${ticket.ticket_token}${extendedTicket.order_code ? ` | Order: ${extendedTicket.order_code}` : ""}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${ticket.ticket_token}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6 pb-16 print:p-0 print:m-0 print:max-w-none">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            href="/aktivitas/agenda/cek-tiket"
            className="min-h-[44px] px-4 py-2 rounded-full bg-surface-card border border-neutral-border hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy transition-colors inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Cek Tiket</span>
          </Link>

          <div className="flex items-center gap-2">
            {extendedTicket.order_code && (
              <span className="px-3 py-1 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/20 font-ui tabular-nums text-[11px] font-bold text-brand-burgundy">
                {extendedTicket.order_code}
              </span>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 py-2 rounded-full bg-surface-card border border-neutral-border text-xs font-semibold text-wine-950 hover:bg-wine-950/5 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>
          </div>
        </div>

        {/* HIPMI Boarding Pass Digital Card */}
        <div className="rounded-xl sm:rounded-2xl bg-[#26090E] text-white border border-brand-antique-gold/45 shadow-modal overflow-hidden print:bg-white print:text-black print:border-black print:shadow-none">
          {/* Top Pass Header */}
          <div className="p-5 sm:p-8 bg-gradient-to-br from-brand-dark-wine via-brand-burgundy to-brand-deep-wine space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2.5 min-w-0">
                {/* Brand Logos Bar */}
                <div className="flex flex-wrap items-center gap-2">
                  <img
                    src="/assets/assets_logo/logo_hipmi.png"
                    alt="HIPMI PT Telkom"
                    className="w-9 h-9 rounded-sm bg-white p-1 object-contain border border-brand-antique-gold/60"
                  />
                  <img
                    src={extendedEvent?.cabinet_logo_url || "/assets/assets_logo/logo_ARTHAKARSA.PNG"}
                    alt="Kabinet HIPMI"
                    className="w-9 h-9 rounded-sm bg-white p-1 object-contain border border-brand-antique-gold/60"
                  />
                  {extendedEvent?.project_logo_url && (
                    <img
                      src={extendedEvent.project_logo_url}
                      alt={extendedEvent.project_name || "Proker"}
                      className="w-9 h-9 rounded-sm bg-white p-1 object-contain border border-brand-antique-gold/60"
                    />
                  )}
                  <span className="pl-1 text-[11px] font-ui uppercase tracking-[0.2em] text-brand-antique-gold font-bold">
                    OFFICIAL DIGITAL PASS
                  </span>
                </div>

                <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-white">
                  {evt?.title || "Event Resmi HIPMI PT Telkom"}
                </h1>
                <p className="text-xs text-gold-200">
                  Kabinet {cabinetName.replace(/^kabinet\s+/i, "")}
                  {extendedEvent?.organizer_unit ? ` • ${extendedEvent.organizer_unit}` : ""}
                </p>
              </div>

              <div className="sm:text-right shrink-0 space-y-1">
                <span className="inline-block px-3.5 py-1.5 rounded-full bg-brand-antique-gold/20 border border-brand-antique-gold/50 text-brand-antique-gold font-ui text-[11px] font-bold uppercase tracking-wider">
                  {ticketType?.name || "Peserta"}
                </span>
                {extendedTicket.order_code && (
                  <span className="block font-ui tabular-nums text-xs text-white/80">
                    {extendedTicket.order_code}
                  </span>
                )}
              </div>
            </div>

            {/* Schedule & Venue Pill Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-black/25 border border-white/10 text-xs text-white/95">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-4 h-4 text-brand-antique-gold shrink-0" />
                <span className="truncate font-medium">{dayDateStr}</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-brand-antique-gold shrink-0" />
                <span className="truncate font-medium tabular-nums">{timeStr}</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-brand-antique-gold shrink-0" />
                <span className="truncate font-medium">{evt?.location || "Universitas Telkom"}</span>
              </div>
            </div>
          </div>

          {/* Perforated Ticket Cutout Line */}
          <div className="relative h-6 flex items-center bg-[#26090E] print:hidden">
            <div className="w-4 h-8 rounded-r-full bg-surface-warm-white -ml-1 shrink-0" />
            <div className="flex-1 border-t-2 border-dashed border-white/20 mx-2" />
            <div className="w-4 h-8 rounded-l-full bg-surface-warm-white -mr-1 shrink-0" />
          </div>

          {/* Lower Boarding-Pass Details + QR Box */}
          <div className="p-5 sm:p-8 pt-4 grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-center">
            <div className="md:col-span-7 space-y-4 sm:space-y-5">
              <div>
                <span className="text-[11px] font-ui uppercase tracking-[0.18em] text-brand-antique-gold/90 block">
                  Nama Peserta
                </span>
                <strong className="font-display text-xl sm:text-2xl font-bold text-white block mt-0.5">
                  {ticket.participant_name}
                </strong>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[11px] font-ui uppercase tracking-wider text-white/80 block">
                    NIM / Identitas
                  </span>
                  <strong className="font-ui tabular-nums text-sm text-white block mt-0.5">
                    {ticket.participant_nim}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] font-ui uppercase tracking-wider text-white/80 block">
                    Jumlah
                  </span>
                  <strong className="text-sm text-white block mt-0.5">
                    1 Tiket Sah
                  </strong>
                </div>
              </div>

              {(extendedTicket.participant_faculty || extendedTicket.participant_study_program) && (
                <div className="text-xs">
                  <span className="text-[11px] font-ui uppercase tracking-wider text-white/80 block">
                    Fakultas / Prodi
                  </span>
                  <strong className="text-white block mt-0.5">
                    {extendedTicket.participant_study_program || "-"}
                  </strong>
                  <span className="text-white/80 block">
                    {extendedTicket.participant_faculty || ""}
                  </span>
                </div>
              )}

              <div>
                <span className="text-[11px] font-ui uppercase tracking-wider text-white/80 block mb-1.5">
                  Status Kehadiran (Check-In)
                </span>
                <div
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 border ${
                    isCancelled
                      ? "bg-rose-950/60 text-rose-200 border-rose-500/40"
                      : ticket.is_checked_in
                        ? "bg-emerald-950/70 text-emerald-200 border-emerald-500/40"
                        : "bg-amber-950/60 text-amber-200 border-amber-400/35"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isCancelled
                      ? "Tiket Dibatalkan"
                      : ticket.is_checked_in
                        ? checkedInLabel
                          ? `Sudah Check-In (${checkedInLabel})`
                          : "Sudah Check-In di Venue"
                        : "Belum Check-In — Siap Scan Registrasi"}
                  </span>
                </div>
              </div>
            </div>

            {/* Right QR & Code128 Verification Card */}
            <div className="md:col-span-5 flex flex-col items-center p-4 rounded-xl bg-black/25 border border-white/10 text-center space-y-2.5">
              <div className="p-2.5 rounded-lg bg-white shadow-inner">
                <img
                  src={`/api/v1/ticketing/tickets/${encodedToken}/qr`}
                  alt={`QR Kehadiran ${ticket.ticket_token}`}
                  className="w-40 h-40 object-contain"
                />
              </div>
              <span className="font-ui tabular-nums text-xs font-bold tracking-wider text-brand-antique-gold">
                {ticket.ticket_token}
              </span>
              <span className="text-[11px] text-white/75">
                Scan QR atau Barcode di meja registrasi venue
              </span>
              <img
                src={`/api/v1/ticketing/tickets/${encodedToken}/barcode`}
                alt={`Barcode ${ticket.ticket_token}`}
                className="w-full max-w-[210px] h-11 object-contain bg-white rounded-sm p-1"
              />
            </div>
          </div>

          {/* Card Footer Strip */}
          <div className="px-5 sm:px-8 py-3.5 bg-black/25 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/75">
            <span>Organizer: {extendedEvent?.organizer_unit || "HIPMI PT Telkom University"}</span>
            <span className="inline-flex items-center gap-1 font-semibold text-brand-antique-gold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified Pass
            </span>
          </div>
        </div>

        {/* Bottom 3 Action Buttons (Download PDF, Add Calendar, Join WA Group) */}
        <div
          className={`grid grid-cols-1 gap-3 print:hidden ${
            extendedEvent?.whatsapp_group_url ? "sm:grid-cols-3" : "sm:grid-cols-2"
          }`}
        >
          <a
            href={`/api/v1/ticketing/tickets/${encodedToken}/pdf`}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-brand-antique-gold hover:bg-gold-400 text-brand-deep-wine text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download E-Ticket (PDF)</span>
          </a>

          <button
            type="button"
            onClick={handleDownloadCalendar}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-surface-white hover:bg-surface-warm-white text-wine-950 border border-neutral-border text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Calendar className="w-4 h-4 text-brand-burgundy shrink-0" />
            <span>Tambah ke Kalender</span>
          </button>

          {extendedEvent?.whatsapp_group_url && (
            <a
              href={extendedEvent.whatsapp_group_url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
              <span>Gabung Grup WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    </PublicShell>
  );
}
