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
        <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto" />
          <h1 className="font-serif text-2xl font-bold text-wine-950">
            E-Tiket Tidak Ditemukan
          </h1>
          <p className="text-xs text-neutral-dark">
            Nomor token atau ID tiket tidak terdaftar atau Anda belum memiliki sesi untuk melihat tiket ini.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/aktivitas/agenda/cek-tiket"
              className="inline-block px-6 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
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
        })}${
          endDate && !Number.isNaN(endDate.getTime())
            ? ` - ${endDate.toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Jakarta",
              })}`
            : ""
        } WIB`
      : "-";

  const isCancelled = ticket.status === "cancelled";

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-6 space-y-6 pb-16 print:p-0 print:m-0 print:max-w-none">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            href="/aktivitas/agenda/cek-tiket"
            className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Pencarian Tiket</span>
          </Link>

          <div className="flex items-center gap-2">
            <a
              href={`/api/v1/ticketing/tickets/${encodedToken}/pdf`}
              className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh E-Tiket PDF</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-full bg-surface-card border border-wine-950/20 text-xs font-semibold text-wine-950 hover:bg-wine-950/5 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-white border-2 border-wine-950/15 shadow-2xl overflow-hidden print:border-black print:shadow-none">
          <div className="p-6 sm:p-8 bg-brand-darkWine text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-mono tracking-[0.2em] text-gold-400 font-bold block">
                  EVENT HIPMI PT TELKOM
                </span>
                <span className="text-xs font-serif text-blush-200 block">
                  Kabinet {cabinetName.replace(/^kabinet\s+/i, "")}
                </span>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight pt-1">
                  {evt?.title || "Event Resmi HIPMI PT Telkom"}
                </h1>
              </div>

              <div className="sm:text-right shrink-0">
                <span className="text-[10px] font-mono text-gold-300 uppercase block">
                  Kategori Tiket
                </span>
                <span className="px-3 py-1 rounded-full bg-gold-500/20 border border-gold-400/40 text-gold-300 font-mono text-xs font-bold uppercase inline-block mt-1">
                  {ticketType?.name || "Peserta"}
                </span>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1">
                <span className="text-[10px] font-mono uppercase text-neutral-light block">
                  Identitas Peserta
                </span>
                <strong className="font-serif text-base text-wine-950 block">
                  {ticket.participant_name}
                </strong>
                <span className="font-mono text-brand-burgundy font-semibold block">
                  NIM: {ticket.participant_nim}
                </span>
                <span className="text-neutral-dark block">{ticket.participant_email}</span>
              </div>

              <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
                  <span>{dayDateStr}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
                  <span>{timeStr}</span>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
                  <span>{evt?.location || "Universitas Telkom"}</span>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#FCF8F6] border border-dashed border-wine-950/25 flex flex-col items-center gap-4 text-center">
              <div className="flex items-center gap-2 text-xs font-semibold text-wine-950">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>QR &amp; Barcode Kehadiran Unik Event</span>
              </div>

              <img
                src={`/api/v1/ticketing/tickets/${encodedToken}/qr`}
                alt={`QR Kehadiran ${ticket.ticket_token}`}
                className="w-44 h-44 rounded-xl bg-white p-2 border border-[#E9E1DC]"
              />

              <img
                src={`/api/v1/ticketing/tickets/${encodedToken}/barcode`}
                alt={`Barcode Kehadiran ${ticket.ticket_token}`}
                className="max-w-full h-16 bg-white p-2 rounded-lg border border-[#E9E1DC]"
              />

              <span className="font-mono text-sm font-bold tracking-wider text-brand-burgundy">
                {ticket.ticket_token}
              </span>

              <div
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                  isCancelled
                    ? "bg-rose-100 text-rose-800"
                    : ticket.is_checked_in
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {isCancelled
                    ? "Tiket Dibatalkan"
                    : ticket.is_checked_in
                      ? "Sudah Check-In di Lokasi Acara"
                      : "Belum Check-In — Tunjukkan Saat Registrasi"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
