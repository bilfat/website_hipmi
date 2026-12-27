"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { useTicketEventDetail } from "@/lib/client/ticket-event";
import { getEventPublicAvailability } from "@/lib/event-sales-window";
import { BrandLoader } from "@/components/ui/brand-loader";
import { ArrowLeft, ArrowRight, Calendar, MapPin, Ticket, Check, ShieldAlert } from "lucide-react";

export default function TicketSelectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<BrandLoader message="Memuat jenis tiket..." />}>
      <TicketSelectionContent params={params} />
    </Suspense>
  );
}

function TicketSelectionContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("invite");
  const { event: evt, loading, error } = useTicketEventDetail(id, inviteToken);
  const ticketTypes = evt?.event_ticket_types ?? [];
  const firstAvailable = ticketTypes.find(
    (tt) => getEventPublicAvailability(evt, tt).isOpen,
  );
  const [selectedTicketId, setSelectedTicketId] = useState("");

  useEffect(() => {
    if (!ticketTypes.some((ticket) => ticket.id === selectedTicketId)) {
      setSelectedTicketId(firstAvailable?.id ?? ticketTypes[0]?.id ?? "");
    }
  }, [ticketTypes, firstAvailable?.id, selectedTicketId]);

  if (!evt) {
    if (loading) return <BrandLoader message="Memuat jenis tiket..." />;
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">Acara Tidak Ditemukan</h1>
          <p className="text-xs text-neutral-dark">{error || "Agenda acara yang Anda cari tidak tersedia atau belum dipublikasikan."}</p>
          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            Kembali ke Daftar Agenda
          </Link>
        </div>
      </PublicShell>
    );
  }

  const selectedTicket = ticketTypes.find((t) => t.id === selectedTicketId) || firstAvailable || ticketTypes[0];
  const selectedAvailability = getEventPublicAvailability(evt, selectedTicket);

  const handleContinue = () => {
    if (!selectedTicket || !selectedAvailability.isOpen) return;
    const inviteQuery = inviteToken
      ? `&invite=${encodeURIComponent(inviteToken)}`
      : "";
    router.push(
      `/aktivitas/agenda/${evt.id}/daftar?ticket_type_id=${encodeURIComponent(selectedTicket.id)}${inviteQuery}`,
    );
  };

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        {/* Navigation Breadcrumb */}
        <Link
          href={
            inviteToken
              ? `/invite/${encodeURIComponent(inviteToken)}`
              : `/aktivitas/agenda/${evt.id}`
          }
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Detail Agenda</span>
        </Link>

        {/* Header Section */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-ui tabular-nums font-bold uppercase bg-wine-950/5 text-neutral-muted">
              Langkah 1 dari 3
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
            Pilih Jenis Tiket
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark">
            Silakan pilih kategori tiket untuk menghadiri <strong>{evt.title}</strong>.
          </p>
        </div>

        {/* Event Quick Info Capsule */}
        <div className="p-4 sm:p-5 rounded-xl bg-surface-card border border-neutral-border flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-brand-burgundy/10 text-brand-burgundy flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <span className="text-neutral-muted block text-[11px]">Waktu Acara</span>
              <strong className="text-wine-950 font-ui tabular-nums">
                {new Date(evt.schedule_start).toLocaleDateString("id-ID", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric"
                })}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gold-500/10 text-gold-700 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <span className="text-neutral-muted block text-[11px]">Lokasi Acara</span>
              <strong className="text-wine-950">{evt.location}</strong>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-surface-soft-neutral text-wine-950 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <span className="text-neutral-muted block text-[11px]">Penyelenggara</span>
              <strong className="text-wine-950">{evt.organizer_unit}</strong>
            </div>
          </div>
        </div>

        {/* Ticket Options Grid */}
        <div className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-wine-950/80 font-ui">
            Pilihan Kategori Tiket
          </h2>

          <div className="space-y-3">
            {ticketTypes.map((tt) => {
              const ttAvailability = getEventPublicAvailability(evt, tt);
              const isSelected = selectedTicketId === tt.id;
              const isDisabled = !ttAvailability.isOpen;

              return (
                <button
                  key={tt.id}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isSelected}
                  onClick={() => !isDisabled && setSelectedTicketId(tt.id)}
                  className={`w-full text-left p-5 sm:p-6 rounded-xl border transition-all relative ${
                    isDisabled
                      ? "opacity-60 bg-neutral-100 border-neutral-300 cursor-not-allowed"
                      : isSelected
                      ? "bg-surface-card border-brand-burgundy shadow-card-hover ring-2 ring-brand-burgundy/20 cursor-pointer"
                      : "bg-surface-card border-neutral-border hover:border-brand-burgundy/40 cursor-pointer"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                            isSelected
                              ? "bg-brand-burgundy border-brand-burgundy text-white"
                              : "border-neutral-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <h3 className="font-display text-lg font-bold text-wine-950">
                          {tt.name}
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-ui font-bold ${
                            ttAvailability.isComingSoon
                              ? "bg-amber-100 text-amber-900"
                              : ttAvailability.isClosed
                                ? "bg-neutral-200 text-neutral-dark"
                                : ttAvailability.isSoldOut
                                  ? "bg-status-error-surface text-status-error"
                                  : "bg-status-success-surface text-emerald-800"
                          }`}
                        >
                          {ttAvailability.statusPillLabel}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-dark pl-7 sm:pl-8">
                        {tt.description || "Akses seminar, e-certificate resmi, coffee break, & merchandise pack."}
                      </p>
                    </div>

                    <div className="sm:text-right pl-7 sm:pl-0 shrink-0">
                      <span className="text-[11px] text-neutral-muted block uppercase font-ui">
                        Harga Tiket
                      </span>
                      <strong className="font-display text-xl sm:text-2xl font-bold text-wine-950 tabular-nums">
                        {tt.price === 0 ? "GRATIS" : `Rp ${tt.price.toLocaleString("id-ID")}`}
                      </strong>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Notice box */}
        <div className="p-4 rounded-xl bg-status-warning-surface border border-status-warning/25 text-xs text-amber-950 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-status-warning shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Ketentuan Pemesanan:</strong> Satu pemesanan hanya berlaku untuk 1 tiket per peserta (single ticket order). Pembayaran tiket berbayar diselesaikan melalui QRIS resmi sesuai batas waktu yang tertera.
          </p>
        </div>

        {/* Bottom Sticky Action Bar */}
        <div className="p-5 sm:p-6 rounded-xl sm:rounded-2xl bg-brand-dark-wine text-white shadow-floating flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="w-full sm:w-auto">
            <span className="text-[11px] uppercase font-ui text-gold-300 block">
              Kategori Terpilih
            </span>
            <div className="font-display text-lg sm:text-xl font-bold flex flex-wrap items-center gap-2">
              <span>{selectedTicket?.name || "Belum dipilih"}</span>
              <span className="text-xs font-ui tabular-nums text-gold-300 font-normal">
                ({selectedTicket?.price === 0 ? "Gratis" : `Rp ${selectedTicket?.price.toLocaleString("id-ID")}`})
              </span>
            </div>
          </div>

          <button
            onClick={handleContinue}
            disabled={!selectedTicket || !selectedAvailability.isOpen}
            className="w-full sm:w-auto min-h-[44px] px-8 py-3 rounded-full bg-brand-burgundy hover:bg-wine-800 text-white font-medium text-xs sm:text-sm shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <span>
              {!selectedTicket || !selectedAvailability.isOpen
                ? selectedAvailability.actionButtonLabel || "Tiket Tidak Tersedia"
                : "Lanjut ke Formulir Data Diri"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </PublicShell>
  );
}
