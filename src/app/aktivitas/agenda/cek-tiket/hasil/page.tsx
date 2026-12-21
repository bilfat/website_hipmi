"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  ArrowRight,
  Ticket,
  Calendar,
  MapPin,
  Clock,
  AlertCircle,
} from "lucide-react";

interface ApiClaimTicket {
  id: string;
  ticket_token: string;
  event_id: string;
  ticket_type_id: string;
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  is_checked_in: boolean;
  status: string;
  events?: { id: string; title: string; schedule_start: string; location: string } | null;
  event_ticket_types?: { id: string; name: string; price: number } | null;
}

interface ApiClaimReservation {
  id: string;
  event_id: string;
  payment_status: string;
  registration_status: string;
  events?: { id: string; title: string; schedule_start: string; location: string } | null;
}

export default function TicketSearchResultPage() {
  return (
    <Suspense fallback={<BrandLoader message="Memuat tiket terdaftar..." />}>
      <TicketSearchResultContent />
    </Suspense>
  );
}

function TicketSearchResultContent() {
  const searchParams = useSearchParams();
  const nim = (searchParams.get("nim") || "").trim();

  const [tickets, setTickets] = useState<ApiClaimTicket[]>([]);
  const [reservations, setReservations] = useState<ApiClaimReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPastHistory, setShowPastHistory] = useState(false);

  useEffect(() => {
    if (!nim) {
      setLoading(false);
      setErrorMsg("NIM tidak ditemukan pada URL.");
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{
          tickets: ApiClaimTicket[];
          reservations: ApiClaimReservation[];
        }>(`/api/v1/ticketing/my-tickets?nim=${encodeURIComponent(nim)}`);
        if (!active) return;
        setTickets(res.tickets ?? []);
        setReservations(res.reservations ?? []);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof ClientApiError
            ? err.message
            : "Sesi verifikasi OTP tidak ditemukan. Silakan verifikasi ulang.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [nim]);

  if (loading) {
    return (
      <PublicShell>
        <BrandLoader message="Memuat daftar tiket Anda..." />
      </PublicShell>
    );
  }

  if (errorMsg) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">Verifikasi OTP Diperlukan</h1>
          <p className="text-xs text-neutral-dark">{errorMsg}</p>
          <Link
            href="/aktivitas/agenda/cek-tiket"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            Verifikasi NIM &amp; OTP Sekarang
          </Link>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        <Link
          href="/aktivitas/agenda/cek-tiket"
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Pencarian NIM</span>
        </Link>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-ui font-bold uppercase bg-status-success-surface text-emerald-800">
              Identitas Terverifikasi
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
            Daftar Tiket &amp; Registrasi
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark">
            Berikut adalah seluruh tiket resmi dan status pendaftaran untuk NIM:{" "}
            <strong className="font-ui tabular-nums text-wine-950">{nim}</strong>
          </p>
        </div>

        {/* Section 1: E-Tickets Issued (Split Active Upcoming vs Collapsible Past History) */}
        {(() => {
          const pastCutoffMs = Date.now() - 12 * 60 * 60 * 1000;
          const isPastTicket = (t: ApiClaimTicket) => {
            if (t.status === "cancelled" || t.is_checked_in) return true;
            const start = t.events?.schedule_start ? new Date(t.events.schedule_start).getTime() : NaN;
            return !Number.isNaN(start) && start < pastCutoffMs;
          };
          const activeTickets = tickets.filter((t) => !isPastTicket(t));
          const pastTickets = tickets.filter((t) => isPastTicket(t));

          const renderTicketCard = (t: ApiClaimTicket) => {
            const evt = t.events;
            const ticketType = t.event_ticket_types;

            return (
              <div
                key={t.id}
                className="p-5 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:border-brand-burgundy/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-ui tabular-nums font-bold px-2 py-0.5 rounded bg-brand-burgundy/10 text-brand-burgundy">
                      {t.ticket_token}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-gold-400/20 text-wine-950">
                      {ticketType?.name || "Regular"}
                    </span>
                    {t.status === "cancelled" ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-status-error-surface text-status-error">
                        Dibatalkan
                      </span>
                    ) : t.is_checked_in ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-neutral-200 text-neutral-dark">
                        Sudah Check-In
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-status-success-surface text-emerald-800">
                        Siap Digunakan
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-lg sm:text-xl font-bold text-wine-950">
                    {evt?.title || "Agenda Organisasi"}
                  </h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-dark pt-1">
                    <span className="flex items-center gap-1.5 font-ui tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                      <span>
                        {evt?.schedule_start
                          ? new Date(evt.schedule_start).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "-"}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-gold-700" />
                      <span>{evt?.location || "Telkom University"}</span>
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-3">
                  <Link
                    href={`/tiket/${encodeURIComponent(t.ticket_token)}`}
                    className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow-card transition-all inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Lihat &amp; Cetak Tiket</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          };

          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-wine-950/80 font-ui tabular-nums flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-brand-burgundy" />
                  <span>Tiket Aktif &amp; Mendatang ({activeTickets.length})</span>
                </h2>
              </div>

              {activeTickets.length > 0 ? (
                <div className="grid grid-cols-1 gap-4">
                  {activeTickets.map(renderTicketCard)}
                </div>
              ) : (
                <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-center space-y-3">
                  <Ticket className="w-10 h-10 text-neutral-300 mx-auto" />
                  <p className="text-xs text-neutral-dark">
                    {tickets.length > 0
                      ? "Tidak ada tiket event mendatang saat ini. Buka riwayat di bawah untuk melihat event sebelumnya."
                      : "Belum ada tiket aktif yang diterbitkan untuk NIM ini."}
                  </p>
                </div>
              )}

              {pastTickets.length > 0 && (
                <div className="pt-2 space-y-3">
                  <button
                    type="button"
                    aria-expanded={showPastHistory}
                    onClick={() => setShowPastHistory((v) => !v)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-neutral-dark" />
                    <span>
                      {showPastHistory
                        ? `Sembunyikan Riwayat Tiket Sebelumnya (${pastTickets.length})`
                        : `Lihat Riwayat Tiket Event Sebelumnya (${pastTickets.length})`}
                    </span>
                  </button>
                  {showPastHistory && (
                    <div className="grid grid-cols-1 gap-4 opacity-90">
                      {pastTickets.map(renderTicketCard)}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Section 2: Pending Reservations / Payments */}
        {reservations.length > 0 && (
          <div className="space-y-4 pt-6 border-t border-neutral-border">
            <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-wine-950/80 font-ui tabular-nums flex items-center gap-2">
              <Clock className="w-4 h-4 text-status-warning" />
              <span>Riwayat Pengajuan &amp; Pembayaran ({reservations.length})</span>
            </h2>

            <div className="grid grid-cols-1 gap-3">
              {reservations.map((res) => (
                <div
                  key={res.id}
                  className="p-4 sm:p-5 rounded-xl bg-surface-card border border-neutral-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-ui tabular-nums text-[11px] text-neutral-muted break-all">{res.id}</span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          res.registration_status === "issued" || res.registration_status === "approved"
                            ? "bg-status-success-surface text-emerald-800"
                            : res.registration_status === "pending_verification"
                            ? "bg-status-warning-surface text-amber-800"
                            : res.registration_status === "reserved"
                            ? "bg-status-info-surface text-blue-800"
                            : "bg-status-error-surface text-status-error"
                        }`}
                      >
                        {res.registration_status}
                      </span>
                    </div>
                    <strong className="text-wine-950 block mt-1 font-display text-sm">
                      {res.events?.title || "Agenda HIPMI"}
                    </strong>
                  </div>

                  <Link
                    href={`/pendaftaran/${res.id}/status`}
                    className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-full border border-neutral-border text-wine-950 hover:bg-surface-warm-white text-xs font-medium self-start sm:self-center shrink-0"
                  >
                    Buka Rincian Status
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-center space-y-3">
          <h2 className="font-display text-lg font-bold text-wine-950">
            Ingin Mengikuti Agenda Lainnya?
          </h2>
          <p className="text-xs text-neutral-dark max-w-md mx-auto">
            Jelajahi seminar, workshop, dan networking session eksklusif bersama para pengusaha muda HIPMI PT Telkom University.
          </p>
          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            Lihat Semua Agenda
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
