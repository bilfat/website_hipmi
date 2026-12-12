"use client";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { FileUploadField } from "@/components/shared/file-upload-field";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  AlertTriangle,
  AlertCircle,
} from "lucide-react";

export default function PaymentQRISPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { store, refresh } = useAppData();

  const reservation = store.reservations.find((r) => r.id === id);
  const evt = store.events.find((e) => e.id === reservation?.event_id);
  const ticketType = store.ticket_types.find((t) => t.id === reservation?.ticket_type_id);

  const [timeLeft, setTimeLeft] = useState<number>(() => {
    if (!reservation?.reservation_expires_at) return 180;
    const diff = Math.floor(
      (new Date(reservation.reservation_expires_at).getTime() - Date.now()) / 1000,
    );
    return diff > 0 ? diff : 0;
  });

  const [isExpired, setIsExpired] = useState(timeLeft <= 0);
  const [proofKey, setProofKey] = useState("");
  const [proofFileName, setProofFileName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isExpired) return;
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
  }, [isExpired]);

  if (!reservation) {
    return (
      <PublicShell>
        <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto" />
          <h1 className="font-serif text-2xl font-bold text-wine-950">
            Data Reservasi Tidak Ditemukan
          </h1>
          <Link
            href="/aktivitas/agenda"
            className="inline-block px-6 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
          >
            Kembali ke Daftar Agenda
          </Link>
        </div>
      </PublicShell>
    );
  }

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const formattedTimer = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExpired) return;
    if (!proofKey) {
      setErrorMsg("Unggah bukti pembayaran QRIS terlebih dahulu (maks. 5 MB → ≤ 1 MB).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");
    try {
      await apiFetch(`/api/v1/ticketing/reservations/${encodeURIComponent(reservation.id)}`, {
        method: "PATCH",
        body: {
          proof_object_key: proofKey,
          proof_file_name: proofFileName || "bukti-qris.jpg",
        },
      });
      await refresh();
      router.push(`/pendaftaran/${reservation.id}/status`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunggah bukti pembayaran.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-6 space-y-8 pb-16">
        <Link
          href={`/aktivitas/agenda/${reservation.event_id}`}
          className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Detail Agenda</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-brand-burgundy/10 text-brand-burgundy">
              TKT-03 • Pembayaran QRIS
            </span>
            <h1 className="font-serif text-3xl font-bold text-wine-950">
              {evt?.title || "Pembayaran Tiket"}
            </h1>
            <p className="text-xs text-neutral-dark">
              {ticketType?.name || "Tiket"} • Total:{" "}
              <strong className="text-brand-burgundy">
                Rp {reservation.amount.toLocaleString("id-ID")}
              </strong>
            </p>
          </div>

          <div
            className={`px-4 py-2.5 rounded-2xl border font-mono text-sm font-bold inline-flex items-center gap-2 shrink-0 ${
              isExpired
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{isExpired ? "KEDALUWARSA" : formattedTimer}</span>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E9E1DC] shadow-lg space-y-6 text-xs"
        >
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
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
            disabled={isExpired || isSubmitting}
            onUploaded={(res) => {
              setProofKey(res.objectKey);
              setProofFileName(res.objectKey.split("/").pop() || "bukti-qris.jpg");
            }}
          />

          <button
            type="submit"
            disabled={isExpired || isSubmitting || !proofKey}
            className="w-full py-3 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-40 text-white font-semibold inline-flex items-center justify-center gap-2"
          >
            <span>{isSubmitting ? "Mengirim..." : "Kirim Bukti Pembayaran"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </PublicShell>
  );
}
