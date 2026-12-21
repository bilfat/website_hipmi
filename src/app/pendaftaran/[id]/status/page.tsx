"use client";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Ticket,
} from "lucide-react";

interface ApiReservationStatus {
  id: string;
  order_code?: string | null;
  event_id: string;
  ticket_type_id: string;
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  participant_phone: string;
  participant_faculty: string;
  participant_study_program: string;
  amount: number;
  payment_status: string;
  registration_status: string;
  reservation_expires_at: string;
  proof_file_name?: string | null;
  proof_submitted_at?: string | null;
  rejection_reason?: string | null;
  issued_tickets?: Array<{ id: string; ticket_token: string; is_checked_in?: boolean; issued_at?: string }>;
}

export default function RegistrationStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const [reservation, setReservation] = useState<ApiReservationStatus | null>(
    () => (store.reservations.find((r) => r.id === id) as ApiReservationStatus | undefined) ?? null,
  );
  const [loading, setLoading] = useState(!reservation);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ reservation: ApiReservationStatus }>(
          `/api/v1/ticketing/reservations/${encodeURIComponent(id)}`,
        );
        if (active) setReservation(res.reservation);
      } catch {
        // Keep existing if available
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <PublicShell>
        <BrandLoader message="Memuat status pendaftaran..." />
      </PublicShell>
    );
  }

  const evt = store.events.find((e) => e.id === reservation?.event_id);
  const ticketType = store.ticket_types.find((t) => t.id === reservation?.ticket_type_id);
  const apiTicket = reservation?.issued_tickets?.[0];
  const storeTicket = store.tickets.find((t) => t.reservation_id === id);
  const ticketToken = apiTicket?.ticket_token || storeTicket?.ticket_token;
  const ticketIssuedAt = apiTicket?.issued_at || storeTicket?.issued_at;
  const ticketCheckedIn = apiTicket?.is_checked_in ?? storeTicket?.is_checked_in ?? false;

  if (!reservation) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">
            Data Registrasi Tidak Ditemukan
          </h1>
          <p className="text-xs text-neutral-dark">
            ID registrasi tidak ditemukan dalam sistem.
          </p>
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

  const isConfirmed =
    reservation.registration_status === "issued" ||
    reservation.registration_status === "confirmed" ||
    reservation.registration_status === "approved" ||
    reservation.payment_status === "paid" ||
    reservation.payment_status === "not_required";
  const isPendingVerification =
    reservation.registration_status === "pending_verification" ||
    reservation.payment_status === "pending_verification";
  const isTemporaryReserved =
    reservation.registration_status === "reserved" ||
    reservation.payment_status === "unpaid";
  const isExpired =
    reservation.registration_status === "expired" ||
    reservation.payment_status === "expired";
  const isRejected =
    reservation.payment_status === "rejected" ||
    reservation.registration_status === "rejected";

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        {/* Navigation Breadcrumb */}
        <Link
          href={`/aktivitas/agenda/${reservation.event_id}`}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Detail Agenda</span>
        </Link>

        {/* Header Section */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-ui font-bold uppercase bg-wine-950/5 text-neutral-muted">
              Status Registrasi
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
            Hasil & Status Pendaftaran
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark">
            Pantau status verifikasi pembayaran dan akses tiket resmi Anda di bawah ini.
          </p>
        </div>

        {/* Status Card Banner */}
        {isConfirmed ? (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-emerald-300 shadow-floating space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-neutral-border">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-status-success-surface text-status-success flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <div>
                  <span className="text-[11px] font-ui font-bold uppercase text-emerald-800 bg-status-success-surface px-2.5 py-0.5 rounded-full">
                    Terverifikasi / Tiket Diterbitkan
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-1">
                    Pendaftaran Berhasil!
                  </h2>
                  <p className="text-xs text-neutral-dark">
                    E-tiket Anda telah diterbitkan dan siap digunakan untuk check-in di lokasi acara.
                  </p>
                </div>
              </div>

              {ticketToken && (
                <Link
                  href={`/tiket/${encodeURIComponent(ticketToken)}`}
                  className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 sm:py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card-hover transition-all flex items-center justify-center gap-2 shrink-0"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Buka E-Tiket Saya</span>
                </Link>
              )}
            </div>

            {ticketToken && (
              <div className="p-4 rounded-xl bg-surface-ivory border border-neutral-border flex flex-wrap items-center justify-between gap-4 text-xs font-ui tabular-nums">
                <div>
                  <span className="text-neutral-muted block text-[11px]">Kode Token Tiket</span>
                  <strong className="text-base text-brand-burgundy break-all">{ticketToken}</strong>
                </div>
                {ticketIssuedAt && (
                  <div>
                    <span className="text-neutral-muted block text-[11px]">Waktu Terbit</span>
                    <span className="text-wine-950">
                      {new Date(ticketIssuedAt).toLocaleString("id-ID", { hour12: false })}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-neutral-muted block text-[11px]">Status Check-in</span>
                  <span className="text-status-success font-bold">
                    {ticketCheckedIn ? "Sudah Hadir" : "Belum Check-In"}
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : isPendingVerification ? (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-amber-300 shadow-floating space-y-4">
            <div className="flex items-center gap-3.5 sm:gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-status-warning-surface text-status-warning flex items-center justify-center shrink-0">
                <Clock className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <div>
                <span className="text-[11px] font-ui font-bold uppercase text-amber-800 bg-status-warning-surface px-2.5 py-0.5 rounded-full">
                  Menunggu Verifikasi Pembayaran
                </span>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-1">
                  Bukti Pembayaran Diterima
                </h2>
                <p className="text-xs text-neutral-dark">
                  Panitia Penyelenggara sedang memeriksa bukti transfer Anda. Status tiket akan otomatis terbarui setelah diverifikasi.
                </p>
              </div>
            </div>
            <p className="text-xs text-neutral-muted pt-2 border-t border-neutral-border">
              File bukti terlampir: <strong className="font-ui tabular-nums text-wine-950 break-all">{reservation.proof_file_name || "bukti-transfer.jpg"}</strong> (Diunggah: {reservation.proof_submitted_at ? new Date(reservation.proof_submitted_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }) : "-"})
            </p>
          </div>
        ) : isTemporaryReserved ? (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-blue-200 shadow-floating space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-status-info-surface text-status-info flex items-center justify-center shrink-0">
                  <Clock className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <div>
                  <span className="text-[11px] font-ui font-bold uppercase text-blue-800 bg-status-info-surface px-2.5 py-0.5 rounded-full">
                    Temporary Reserved
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-1">
                    Menunggu Pembayaran QRIS
                  </h2>
                  <p className="text-xs text-neutral-dark">
                    Selesaikan transfer via QRIS dalam batas waktu 5 menit.
                  </p>
                </div>
              </div>
              <Link
                href={`/pendaftaran/${reservation.id}/bayar`}
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shrink-0 transition-colors"
              >
                Bayar Sekarang
              </Link>
            </div>
          </div>
        ) : isExpired ? (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-status-error/25 shadow-floating space-y-4 text-center">
            <AlertTriangle className="w-10 h-10 sm:w-12 sm:h-12 text-status-error mx-auto" />
            <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950">
              Reservasi Kadaluarsa
            </h2>
            <p className="text-xs text-neutral-dark max-w-md mx-auto">
              Waktu pembayaran 5 menit telah berakhir. Kuota telah dikembalikan secara otomatis.
            </p>
            <Link
              href={`/aktivitas/agenda/${reservation.event_id}/tiket`}
              className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
            >
              Pesan Tiket Ulang
            </Link>
          </div>
        ) : (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-rose-300 shadow-floating space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="w-12 h-12 rounded-xl bg-status-error-surface text-status-error flex items-center justify-center shrink-0">
                  <XCircle className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-wine-950">
                    Pembayaran Ditolak &amp; Reservasi Dibatalkan
                  </h2>
                  <p className="text-xs text-neutral-dark">
                    {reservation.rejection_reason
                      ? `Alasan: ${reservation.rejection_reason}. Silakan pesan tiket kembali dari awal dan unggah bukti pembayaran yang sesuai.`
                      : "Bukti transfer tidak sesuai atau tidak dapat dibaca. Kuota telah dikembalikan dan silakan beli tiket ulang."}
                  </p>
                </div>
              </div>
              <Link
                href={`/aktivitas/agenda/${reservation.event_id}/tiket`}
                className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shrink-0 text-center transition-colors"
              >
                Beli Tiket Ulang
              </Link>
            </div>
          </div>
        )}

        {/* Unique Order Code Highlight */}
        {reservation.order_code && (
          <div className="p-5 rounded-xl sm:rounded-2xl bg-surface-warm-white border border-brand-antique-gold flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-ui uppercase tracking-wider text-brand-burgundy font-bold block">
                ID Order Unik Anda
              </span>
              <strong className="font-ui tabular-nums text-xl sm:text-2xl font-bold text-wine-950 tracking-wider break-all">
                {reservation.order_code}
              </strong>
              <span className="text-[11px] text-neutral-dark block">
                Simpan ID Order ini untuk melacak status pembayaran atau mengunduh E-Ticket kapan saja di menu Cek Tiket tanpa OTP.
              </span>
            </div>
            <Link
              href={`/aktivitas/agenda/cek-tiket?order=${encodeURIComponent(reservation.order_code)}`}
              className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-full bg-surface-white border border-neutral-border hover:border-brand-burgundy text-xs font-semibold text-brand-burgundy shrink-0 self-start sm:self-center"
            >
              Lacak Pesanan Ini →
            </Link>
          </div>
        )}

        {/* Details Card */}
        <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card-hover space-y-4">
          <h3 className="font-display text-base font-bold text-wine-950 pb-2 border-b border-neutral-border">
            Rincian Pendaftaran
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-neutral-muted block">Nama Peserta:</span>
              <strong className="text-wine-950">{reservation.participant_name}</strong>
            </div>
            <div>
              <span className="text-neutral-muted block">NIM:</span>
              <strong className="text-wine-950 font-ui tabular-nums">{reservation.participant_nim}</strong>
            </div>
            <div>
              <span className="text-neutral-muted block">Fakultas / Prodi:</span>
              <span className="text-wine-950">
                {reservation.participant_faculty} — {reservation.participant_study_program}
              </span>
            </div>
            <div>
              <span className="text-neutral-muted block">Nomor WhatsApp:</span>
              <span className="text-wine-950 tabular-nums">{reservation.participant_phone}</span>
            </div>
            <div>
              <span className="text-neutral-muted block">Agenda Kegiatan:</span>
              <strong className="text-wine-950">{evt?.title}</strong>
            </div>
            <div>
              <span className="text-neutral-muted block">Kategori & Harga Tiket:</span>
              <strong className="text-wine-950 tabular-nums">
                {ticketType?.name} ({reservation.amount === 0 ? "Gratis" : `Rp ${reservation.amount.toLocaleString("id-ID")}`})
              </strong>
            </div>
          </div>
        </div>

        {/* Navigation Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
          >
            ← Kembali ke Katalog Agenda
          </Link>

          <Link
            href="/aktivitas/agenda/cek-tiket"
            className="min-h-[44px] inline-flex items-center text-xs font-semibold text-brand-burgundy hover:underline"
          >
            Cek Tiket Lain via NIM →
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
