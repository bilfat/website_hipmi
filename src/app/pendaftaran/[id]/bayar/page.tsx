"use client";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { patchEntityInSlice } from "@/lib/client/app-data-patchers";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  AlertTriangle,
  AlertCircle,
} from "lucide-react";

interface ApiReservationDetail {
  id: string;
  event_id: string;
  ticket_type_id: string;
  amount: number;
  payment_status: string;
  registration_status: string;
  reservation_expires_at: string;
  rejection_reason?: string | null;
  event_title?: string | null;
  event_qris_url?: string | null;
}

export default function PaymentQRISPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { store, patchPayload } = useAppData();

  const [reservation, setReservation] = useState<ApiReservationDetail | null>(
    () => (store.reservations.find((r) => r.id === id) as ApiReservationDetail | undefined) ?? null,
  );
  const [loading, setLoading] = useState(!reservation);
  const [timeLeft, setTimeLeft] = useState<number>(300);
  const [isExpired, setIsExpired] = useState(false);
  const [proofKey, setProofKey] = useState("");
  const [proofFileName, setProofFileName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ reservation: ApiReservationDetail }>(
          `/api/v1/ticketing/reservations/${encodeURIComponent(id)}`,
        );
        if (!active) return;
        setReservation(res.reservation);
        if (res.reservation.reservation_expires_at) {
          const diff = Math.floor(
            (new Date(res.reservation.reservation_expires_at).getTime() - Date.now()) / 1000,
          );
          const safeDiff = diff > 0 ? diff : 0;
          setTimeLeft(safeDiff);
          setIsExpired(safeDiff <= 0);
        }
      } catch {
        if (active) setReservation(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (loading || !reservation || isExpired || reservation.payment_status === "rejected") return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsExpired(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [loading, reservation, isExpired]);

  if (loading) {
    return (
      <PublicShell>
        <BrandLoader message="Memuat detail pembayaran reservasi..." />
      </PublicShell>
    );
  }

  if (!reservation) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">
            Reservasi Tidak Ditemukan atau Sesi 5 Menit Berakhir
          </h1>
          <p className="text-xs text-neutral-dark max-w-md mx-auto">
            Batas waktu pembayaran 5 menit telah berakhir sehingga reservasi otomatis dihapus dan kuota dikembalikan. Silakan lakukan pemesanan ulang dari halaman agenda.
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

  const evt = store.events.find((e) => e.id === reservation.event_id);
  const ticketType = store.ticket_types.find((t) => t.id === reservation.ticket_type_id);
  const resolvedEventTitle = reservation.event_title || evt?.title || "Pembayaran Tiket";
  const resolvedQrisUrl =
    reservation.event_qris_url || evt?.qris_image_url || evt?.qris_demo_image || null;
  const isRejectedOrder =
    reservation.payment_status === "rejected" ||
    reservation.registration_status === "rejected";
  const uploadBlocked = isExpired || isRejectedOrder;

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const formattedTimer = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadBlocked) return;
    if (!proofKey) {
      setErrorMsg("Unggah bukti pembayaran QRIS terlebih dahulu (maks. 5 MB → ≤ 1 MB).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      await apiFetch(`/api/v1/ticketing/reservations/${encodeURIComponent(reservation.id)}`, {
        method: "PATCH",
        skipGlobalMutationEvent: true,
        body: {
          proof_object_key: proofKey,
          proof_file_name: proofFileName || "bukti-qris.jpg",
        },
      });
      patchPayload((prev) => ({
        ...prev,
        reservations: patchEntityInSlice(prev.reservations, reservation.id, {
          payment_status: "pending_verification",
          registration_status: "pending_verification",
          proof_file_name: proofFileName || "bukti-qris.jpg",
          proof_submitted_at: new Date().toISOString(),
        }),
      }));
      router.push(`/pendaftaran/${reservation.id}/status`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunggah bukti pembayaran.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8 pb-16">
        <Link
          href={`/aktivitas/agenda/${reservation.event_id}`}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Detail Agenda</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-ui font-bold uppercase bg-brand-burgundy/10 text-brand-burgundy">
              Pembayaran QRIS • Sesi 5 Menit
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
              {resolvedEventTitle}
            </h1>
            <p className="text-xs text-neutral-dark">
              {ticketType?.name || "Tiket"} • Total:{" "}
              <strong className="text-brand-burgundy tabular-nums">
                Rp {reservation.amount.toLocaleString("id-ID")}
              </strong>
            </p>
          </div>

          {!isRejectedOrder && (
            <div
              className={`px-4 py-2.5 rounded-xl border font-ui tabular-nums text-sm font-bold inline-flex items-center gap-2 shrink-0 self-start sm:self-auto ${
                uploadBlocked
                  ? "bg-status-error-surface border-status-error/25 text-status-error"
                  : "bg-status-warning-surface border-amber-200 text-amber-900"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{uploadBlocked ? "KEDALUWARSA" : formattedTimer}</span>
            </div>
          )}
        </div>

        {isRejectedOrder && (
          <div role="alert" className="p-4 sm:p-5 rounded-xl bg-status-error-surface border border-status-error/25 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <strong className="block">Pembayaran Ditolak &amp; Reservasi Dibatalkan</strong>
              <p>
                {reservation.rejection_reason
                  ? `Alasan: ${reservation.rejection_reason}. Silakan pesan tiket ulang dari awal.`
                  : "Bukti sebelumnya ditolak dan kuota telah dikembalikan. Silakan beli tiket ulang."}
              </p>
            </div>
            <Link
              href={`/aktivitas/agenda/${reservation.event_id}/tiket`}
              className="min-h-[44px] px-4 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white font-semibold inline-flex items-center justify-center shrink-0 transition-colors"
            >
              Beli Tiket Ulang
            </Link>
          </div>
        )}

        {resolvedQrisUrl ? (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border shadow-sm flex flex-col items-center gap-3 text-center">
            <span className="text-xs font-semibold text-wine-950">Scan QRIS Resmi Event</span>
            <img
              src={resolvedQrisUrl}
              alt={`QRIS ${resolvedEventTitle}`}
              className="w-56 h-56 object-contain rounded-lg border border-neutral-border p-2 bg-surface-white"
            />
            <span className="text-[11px] text-neutral-dark tabular-nums">
              Pastikan nominal transfer sesuai dengan tagihan Rp {reservation.amount.toLocaleString("id-ID")}.
            </span>
          </div>
        ) : (
          <div className="p-5 sm:p-6 rounded-xl sm:rounded-2xl bg-status-warning-surface border border-amber-200 text-xs text-amber-900 text-center space-y-1">
            <strong className="block">QRIS Event Belum Diunggah Penyelenggara</strong>
            <span>
              Hubungi panitia {evt?.organizer_unit || "penyelenggara"} bila kode QRIS pembayaran belum tampil pada halaman ini.
            </span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border shadow-card-hover space-y-6 text-xs"
        >
          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-xl bg-status-error-surface border border-status-error/25 text-status-error flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <FileUploadField
            category="ticket_payment_proof"
            entityId={reservation.id}
            label="Bukti Transfer / Screenshot QRIS * (maks. 5 MB → dikompres ≤ 1 MB)"
            value={proofKey || undefined}
            isPrivate
            disabled={uploadBlocked || isSubmitting}
            onUploaded={(res) => {
              setProofKey(res.objectKey);
              setProofFileName(res.objectKey.split("/").pop() || "bukti-qris.jpg");
            }}
          />

          <button
            type="submit"
            disabled={uploadBlocked || isSubmitting || !proofKey}
            className="w-full min-h-[44px] py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine disabled:opacity-40 text-white font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{isSubmitting ? "Mengirim..." : "Kirim Bukti Pembayaran"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </PublicShell>
  );
}
