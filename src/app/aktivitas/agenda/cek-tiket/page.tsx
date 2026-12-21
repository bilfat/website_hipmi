"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch } from "@/lib/client/api";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Search,
  Ticket,
} from "lucide-react";

interface OrderLookupResult {
  id: string;
  order_code?: string | null;
  event_id: string;
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  participant_faculty: string;
  participant_study_program: string;
  amount: number;
  payment_status: string;
  registration_status: string;
  rejection_reason?: string | null;
  events?: {
    id: string;
    title: string;
    schedule_start: string;
    schedule_end?: string | null;
    location: string;
    whatsapp_group_url?: string | null;
    poster_url?: string | null;
  } | null;
  event_ticket_types?: {
    id: string;
    name: string;
    price: number;
  } | null;
  issued_tickets?:
    | Array<{
        id: string;
        ticket_token: string;
        is_checked_in?: boolean;
        issued_at?: string;
      }>
    | {
        id: string;
        ticket_token: string;
        is_checked_in?: boolean;
        issued_at?: string;
      }
    | null;
}

export default function CekTiketPage() {
  const [searchInput, setSearchInput] = useState("");
  const [verifier, setVerifier] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [orderResults, setOrderResults] = useState<OrderLookupResult[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const preOrder = new URLSearchParams(window.location.search).get("order");
    if (preOrder) {
      setSearchInput(preOrder);
    }
  }, []);

  const handleOrderLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError("");
    setOrderResults([]);

    if (!searchInput.trim() || !verifier.trim()) {
      setLookupError(
        "Masukkan ID Order, Kode Tiket, atau Nama Event beserta NIM/Email Anda.",
      );
      return;
    }

    setLookupLoading(true);
    try {
      const res = await apiFetch<{
        reservation?: OrderLookupResult;
        reservations?: OrderLookupResult[];
      }>("/api/v1/ticketing/lookup-order", {
        method: "POST",
        body: {
          order_code: searchInput.trim(),
          verifier: verifier.trim(),
        },
      });
      const list =
        res.reservations && res.reservations.length > 0
          ? res.reservations
          : res.reservation
            ? [res.reservation]
            : [];
      setOrderResults(list);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : "Pesanan tidak ditemukan atau NIM/Email tidak cocok.",
      );
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        <Link
          href="/aktivitas/agenda"
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Daftar Agenda</span>
        </Link>

        {/* Header Section */}
        <div className="text-center space-y-2.5 sm:space-y-3">
          <span className="text-[11px] px-3 py-1 rounded-full font-ui font-bold uppercase bg-gold-500/10 text-gold-700 border border-gold-400/20">
            Lacak Pesanan &amp; E-Ticket
          </span>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
            Cek Status E-Tiket Saya
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark max-w-lg mx-auto">
            Cek cepat status pesanan atau unduh E-Ticket langsung memakai{" "}
            <strong>ID Order Unik</strong>, <strong>Kode Tiket</strong>, atau{" "}
            <strong>Nama Event</strong> beserta NIM/Email terdaftar.
          </p>
        </div>

        <div className="space-y-6">
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-floating space-y-5">
            {lookupError && (
              <div role="alert" className="p-4 rounded-xl bg-status-error-surface border border-status-error/25 text-status-error text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{lookupError}</span>
              </div>
            )}

            <form onSubmit={handleOrderLookup} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="cek-tiket-order" className="text-xs font-semibold text-wine-950 block">
                  ID Order Unik / Kode Tiket / Nama Event
                </label>
                <input
                  id="cek-tiket-order"
                  type="text"
                  required
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Contoh: ORD-A1B2C3D4, EVT-..., atau Nama Event (mis. test)"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cek-tiket-verifier" className="text-xs font-semibold text-wine-950 block">
                  NIM atau Email Terdaftar (Verifikasi)
                </label>
                <input
                  id="cek-tiket-verifier"
                  type="text"
                  required
                  value={verifier}
                  onChange={(e) => setVerifier(e.target.value)}
                  placeholder="Masukkan NIM atau alamat email yang dipakai saat order"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-surface-white border border-neutral-border focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90"
                />
              </div>

              <button
                type="submit"
                disabled={lookupLoading}
                className="w-full min-h-[48px] py-3.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card-hover transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>
                  {lookupLoading
                    ? "Mencari Pesanan..."
                    : "Lihat Status & E-Tiket Sekarang"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {orderResults.map((orderResult) => {
            const rawIssued = orderResult.issued_tickets;
            const issuedTicket = Array.isArray(rawIssued)
              ? (rawIssued[0] ?? null)
              : (rawIssued ?? null);
            const isApproved = Boolean(
              orderResult.payment_status === "paid" ||
                orderResult.payment_status === "not_required" ||
                orderResult.registration_status === "issued" ||
                orderResult.registration_status === "approved",
            );
            const isPendingVerification =
              orderResult.payment_status === "pending_verification";
            const isRejected = orderResult.payment_status === "rejected";
            const isAwaitingPayment =
              orderResult.payment_status === "unpaid" &&
              orderResult.registration_status === "reserved";

            return (
              <div
                key={orderResult.id}
                className="p-5 sm:p-7 rounded-xl sm:rounded-2xl bg-surface-white border border-brand-antique-gold shadow-card-hover space-y-5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-neutral-border">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {orderResult.order_code && (
                        <span className="px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy font-ui tabular-nums font-bold text-[11px]">
                          {orderResult.order_code}
                        </span>
                      )}
                      {orderResult.event_ticket_types?.name && (
                        <span className="px-2.5 py-0.5 rounded-full bg-surface-warm-white border border-neutral-border text-wine-950 font-bold text-[11px]">
                          {orderResult.event_ticket_types.name}
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950">
                      {orderResult.events?.title || "Event HIPMI PT Telkom"}
                    </h2>
                    {orderResult.events && (
                      <div className="flex flex-wrap items-center gap-3 text-neutral-dark pt-0.5">
                        <span className="inline-flex items-center gap-1 font-ui tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                          {new Date(
                            orderResult.events.schedule_start,
                          ).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-brand-burgundy" />
                          {orderResult.events.location}
                        </span>
                      </div>
                    )}
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase ${
                      isApproved
                        ? "bg-status-success-surface text-emerald-800"
                        : isPendingVerification
                          ? "bg-status-warning-surface text-amber-800"
                          : isRejected
                            ? "bg-status-error-surface text-status-error"
                            : "bg-status-info-surface text-blue-800"
                    }`}
                  >
                    {isApproved
                      ? "Disetujui • E-Tiket Terbit"
                      : isPendingVerification
                        ? "Pending Verifikasi"
                        : isRejected
                          ? "Bukti Ditolak"
                          : isAwaitingPayment
                            ? "Menunggu Pembayaran"
                            : "Kedaluwarsa"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-surface-warm-white border border-neutral-border">
                  <div>
                    <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                      Nama Peserta
                    </span>
                    <strong className="text-wine-950">
                      {orderResult.participant_name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                      NIM
                    </span>
                    <strong className="font-ui tabular-nums text-wine-950">
                      {orderResult.participant_nim}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] font-ui uppercase text-neutral-muted block">
                      Nominal
                    </span>
                    <strong className="font-ui tabular-nums text-brand-burgundy">
                      {orderResult.amount > 0
                        ? `Rp ${orderResult.amount.toLocaleString("id-ID")}`
                        : "GRATIS"}
                    </strong>
                  </div>
                </div>

                {isRejected && orderResult.rejection_reason && (
                  <div className="p-3.5 rounded-xl bg-status-error-surface border border-status-error/25 text-status-error">
                    <strong>Alasan Penolakan:</strong>{" "}
                    {orderResult.rejection_reason}
                  </div>
                )}

                {isPendingVerification && (
                  <div className="p-3.5 rounded-xl bg-status-warning-surface border border-status-warning/25 text-amber-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      Bukti pembayaran sudah masuk dan sedang dicek oleh
                      panitia. Setelah di-approve, E-Ticket dan PDF otomatis
                      dikirim ke email Anda.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {isApproved && issuedTicket && (
                    <>
                      <Link
                        href={`/tiket/${encodeURIComponent(issuedTicket.ticket_token)}`}
                        className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
                      >
                        <Ticket className="w-4 h-4" />
                        <span>Lihat E-Tiket</span>
                      </Link>
                      <a
                        href={`/api/v1/ticketing/tickets/${encodeURIComponent(issuedTicket.ticket_token)}/pdf`}
                        className="min-h-[44px] px-5 py-2.5 rounded-full bg-surface-warm-white border border-neutral-border text-wine-950 font-semibold inline-flex items-center gap-2"
                      >
                        <Download className="w-4 h-4 text-brand-burgundy" />
                        <span>Unduh PDF</span>
                      </a>
                      {orderResult.events?.whatsapp_group_url && (
                        <a
                          href={orderResult.events.whatsapp_group_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-5 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Gabung Grup WA</span>
                        </a>
                      )}
                    </>
                  )}

                  {(isAwaitingPayment || isRejected) && (
                    <Link
                      href={`/pendaftaran/${encodeURIComponent(orderResult.id)}/bayar`}
                      className="min-h-[44px] px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <span>
                        {isRejected
                          ? "Unggah Ulang Bukti Bayar"
                          : "Lanjutkan Bayar QRIS"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  <Link
                    href={`/pendaftaran/${encodeURIComponent(orderResult.id)}/status`}
                    className="min-h-[44px] px-4 py-2.5 rounded-full border border-neutral-border text-neutral-dark hover:text-wine-950 font-semibold inline-flex items-center"
                  >
                    Lihat Detail Registrasi →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PublicShell>
  );
}
