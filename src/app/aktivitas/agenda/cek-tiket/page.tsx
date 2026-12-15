"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
  KeyRound,
  MapPin,
  Search,
  Ticket,
} from "lucide-react";

type LookupMode = "order_code" | "nim_otp";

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
  issued_tickets?: Array<{
    id: string;
    ticket_token: string;
    is_checked_in?: boolean;
    issued_at?: string;
  }>;
}

export default function CekTiketPage() {
  const router = useRouter();
  const [mode, setMode] = useState<LookupMode>("order_code");

  // Fast ID Order Lookup (NO OTP)
  const [orderCode, setOrderCode] = useState("");
  const [verifier, setVerifier] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [orderResult, setOrderResult] = useState<OrderLookupResult | null>(null);

  // NIM + OTP Lookup
  const [nim, setNim] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const preOrder = new URLSearchParams(window.location.search).get("order");
    if (preOrder) {
      setOrderCode(preOrder);
      setMode("order_code");
    }
  }, []);

  const handleOrderLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError("");
    setOrderResult(null);

    if (!orderCode.trim() || !verifier.trim()) {
      setLookupError("Masukkan ID Order Unik (atau Kode Tiket) beserta NIM atau Email Anda.");
      return;
    }

    setLookupLoading(true);
    try {
      const res = await apiFetch<{ reservation: OrderLookupResult }>(
        "/api/v1/ticketing/lookup-order",
        {
          method: "POST",
          body: {
            order_code: orderCode.trim(),
            verifier: verifier.trim(),
          },
        },
      );
      setOrderResult(res.reservation);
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

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError("");

    const cleanNim = nim.trim();
    if (!cleanNim || cleanNim.length < 4) {
      setOtpError("Harap masukkan NIM lengkap Anda (minimal 4 karakter).");
      return;
    }

    setOtpLoading(true);
    try {
      const res = await apiFetch<{ masked_email?: string; ttl_minutes?: number }>(
        "/api/v1/ticketing/otp/request",
        {
          method: "POST",
          body: { nim: cleanNim },
        },
      );
      const maskedQuery = res.masked_email
        ? `&masked_email=${encodeURIComponent(res.masked_email)}`
        : "";
      router.push(
        `/aktivitas/agenda/cek-tiket/otp?nim=${encodeURIComponent(cleanNim)}${maskedQuery}`,
      );
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "Gagal memproses pencarian NIM.");
    } finally {
      setOtpLoading(false);
    }
  };

  const issuedTicket = orderResult?.issued_tickets?.[0] ?? null;
  const isApproved = Boolean(
    orderResult &&
      (orderResult.payment_status === "paid" ||
        orderResult.payment_status === "not_required" ||
        orderResult.registration_status === "issued" ||
        orderResult.registration_status === "approved"),
  );
  const isPendingVerification =
    orderResult?.payment_status === "pending_verification";
  const isRejected = orderResult?.payment_status === "rejected";
  const isAwaitingPayment =
    orderResult?.payment_status === "unpaid" &&
    orderResult?.registration_status === "reserved";

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        <Link
          href="/aktivitas/agenda"
          className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Daftar Agenda</span>
        </Link>

        {/* Header Section */}
        <div className="text-center space-y-2.5 sm:space-y-3">
          <span className="text-[11px] px-3 py-1 rounded-full font-mono font-bold uppercase bg-gold-500/10 text-gold-700 border border-gold-400/20">
            Lacak Pesanan &amp; E-Ticket
          </span>
          <h1 className="font-serif text-2xl sm:text-4xl font-bold text-wine-950">
            Cek Status E-Tiket Saya
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark max-w-lg mx-auto">
            Cek cepat status pesanan atau unduh E-Ticket langsung memakai <strong>ID Order Unik</strong> tanpa OTP, atau cari seluruh riwayat tiket memakai NIM.
          </p>
        </div>

        {/* 2 Mode Tabs */}
        <div className="p-1.5 rounded-2xl bg-surface-card border border-wine-950/15 grid grid-cols-2 gap-1.5 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => setMode("order_code")}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mode === "order_code"
                ? "bg-brand-burgundy text-white shadow-sm"
                : "text-neutral-dark hover:text-wine-950"
            }`}
          >
            Cek via ID Order (Tanpa OTP)
          </button>
          <button
            type="button"
            onClick={() => setMode("nim_otp")}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mode === "nim_otp"
                ? "bg-brand-burgundy text-white shadow-sm"
                : "text-neutral-dark hover:text-wine-950"
            }`}
          >
            Semua Tiket NIM (OTP)
          </button>
        </div>

        {mode === "order_code" ? (
          <div className="space-y-6">
            <div className="p-4 sm:p-8 rounded-xl sm:rounded-3xl bg-surface-card border border-wine-950/15 shadow-xl space-y-5">
              {lookupError && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lookupError}</span>
                </div>
              )}

              <form onSubmit={handleOrderLookup} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-wine-950 block">
                    ID Order Unik / Kode Tiket
                  </label>
                  <input
                    type="text"
                    required
                    value={orderCode}
                    onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: ORD-A1B2C3D4 atau EVT-..."
                    className="w-full px-4 py-3 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm font-mono uppercase text-wine-950"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-wine-950 block">
                    NIM atau Email Terdaftar (Verifikasi)
                  </label>
                  <input
                    type="text"
                    required
                    value={verifier}
                    onChange={(e) => setVerifier(e.target.value)}
                    placeholder="Masukkan NIM atau alamat email yang dipakai saat order"
                    className="w-full px-4 py-3 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950"
                  />
                </div>

                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="w-full min-h-[48px] py-3.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs sm:text-sm font-semibold shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>
                    {lookupLoading ? "Mencari Pesanan..." : "Lihat Status & E-Tiket Sekarang"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            {orderResult && (
              <div className="p-4 sm:p-7 rounded-xl sm:rounded-3xl bg-white border border-[#E8B577] shadow-lg space-y-5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E9E1DC]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {orderResult.order_code && (
                        <span className="px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy font-mono font-bold text-[11px]">
                          {orderResult.order_code}
                        </span>
                      )}
                      {orderResult.event_ticket_types?.name && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 font-bold text-[11px]">
                          {orderResult.event_ticket_types.name}
                        </span>
                      )}
                    </div>
                    <h2 className="font-serif text-xl sm:text-2xl font-bold text-wine-950">
                      {orderResult.events?.title || "Event HIPMI PT Telkom"}
                    </h2>
                    {orderResult.events && (
                      <div className="flex flex-wrap items-center gap-3 text-neutral-dark pt-0.5">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                          {new Date(orderResult.events.schedule_start).toLocaleDateString(
                            "id-ID",
                            {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            },
                          )}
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
                        ? "bg-emerald-100 text-emerald-800"
                        : isPendingVerification
                          ? "bg-amber-100 text-amber-800"
                          : isRejected
                            ? "bg-rose-100 text-rose-800"
                            : "bg-blue-100 text-blue-800"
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-neutral-light block">
                      Nama Peserta
                    </span>
                    <strong className="text-wine-950">
                      {orderResult.participant_name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-neutral-light block">
                      NIM
                    </span>
                    <strong className="font-mono text-wine-950">
                      {orderResult.participant_nim}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-neutral-light block">
                      Nominal
                    </span>
                    <strong className="font-mono text-brand-burgundy">
                      {orderResult.amount > 0
                        ? `Rp ${orderResult.amount.toLocaleString("id-ID")}`
                        : "GRATIS"}
                    </strong>
                  </div>
                </div>

                {isRejected && orderResult.rejection_reason && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800">
                    <strong>Alasan Penolakan:</strong> {orderResult.rejection_reason}
                  </div>
                )}

                {isPendingVerification && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      Bukti pembayaran sudah masuk dan sedang dicek oleh panitia. Setelah di-approve, E-Ticket dan PDF otomatis dikirim ke email Anda.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {isApproved && issuedTicket && (
                    <>
                      <Link
                        href={`/tiket/${encodeURIComponent(issuedTicket.ticket_token)}`}
                        className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-2 shadow-sm"
                      >
                        <Ticket className="w-4 h-4" />
                        <span>Buka E-Ticket Digital</span>
                      </Link>
                      <a
                        href={`/api/v1/ticketing/tickets/${encodeURIComponent(issuedTicket.ticket_token)}/pdf`}
                        className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 font-semibold inline-flex items-center gap-2"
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
                      className="min-h-[44px] px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-2"
                    >
                      <span>{isRejected ? "Unggah Ulang Bukti Bayar" : "Lanjutkan Bayar QRIS"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  <Link
                    href={`/pendaftaran/${encodeURIComponent(orderResult.id)}/status`}
                    className="min-h-[44px] px-4 py-2.5 rounded-full border border-[#E9E1DC] text-neutral-dark hover:text-wine-950 font-semibold inline-flex items-center"
                  >
                    Lihat Detail Registrasi →
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 sm:p-8 rounded-3xl bg-surface-card border border-wine-950/15 shadow-xl space-y-6">
            {otpError && (
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{otpError}</span>
              </div>
            )}

            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-wine-950 block">
                  Nomor Induk Mahasiswa (NIM)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={nim}
                    onChange={(e) => setNim(e.target.value)}
                    placeholder="Contoh: 1301213001"
                    className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm font-mono text-wine-950"
                  />
                  <Search className="w-5 h-5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <button
                type="submit"
                disabled={otpLoading}
                className="w-full py-3.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs sm:text-sm font-semibold shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{otpLoading ? "Mengirimkan Kode..." : "Minta Kode OTP Verifikasi"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
