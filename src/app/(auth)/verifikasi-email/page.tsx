"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import { MailCheck, AlertCircle, CheckCircle2, RotateCw, ArrowLeft } from "lucide-react";

function EmailVerificationContent() {
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";

  const [timer, setTimer] = useState(60);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (timer <= 0) return;
    const interval = setInterval(() => setTimer((t) => t - 1), 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const handleResend = async () => {
    if (!emailParam) {
      setErrorMsg("Alamat email tidak ditemukan. Silakan kembali ke halaman pendaftaran.");
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setIsResending(true);
    try {
      await apiFetch("/api/v1/auth/resend-verification", {
        method: "POST",
        body: { email: emailParam },
      });
      setStatusMsg(
        "Email verifikasi baru telah dikirim via Brevo. Periksa kotak masuk atau folder spam Anda."
      );
      setTimer(60);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Gagal mengirim ulang email verifikasi.");
      }
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="bg-surface-card border border-neutral-border rounded-xl sm:rounded-2xl p-5 sm:p-8 shadow-floating relative overflow-hidden">
      <div className="space-y-3 mb-6 text-center sm:text-left">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-success-surface border border-emerald-200/60 text-emerald-800 text-xs font-semibold">
          <MailCheck className="w-3.5 h-3.5 text-status-success" />
          <span>Verifikasi Alamat Email</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
          Periksa Email Anda
        </h1>
        <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
          Kami telah mengirimkan tautan aktivasi akun ke{" "}
          <strong className="text-brand-burgundy font-medium break-all">
            {emailParam || "alamat email yang Anda daftarkan"}
          </strong>
          . Klik tautan tersebut untuk mengaktifkan akun HIPMI CENTRAL Anda.
        </p>
      </div>

      {statusMsg && (
        <div role="status" className="mb-5 p-3.5 rounded-lg bg-status-success-surface border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-status-success flex-shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="mb-5 p-3.5 rounded-lg bg-status-error-surface border border-status-error/25 text-status-error text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-status-error flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="p-4 rounded-xl bg-surface-ivory/80 border border-neutral-border text-xs text-neutral-dark space-y-2 mb-6">
        <p className="font-semibold text-wine-950">Penting: Batas Waktu Verifikasi 30 Menit</p>
        <ul className="list-disc pl-4 space-y-1">
          <li>Harap selesaikan verifikasi email dalam <strong>30 menit</strong> setelah mendaftar. Jika lewat 30 menit tanpa verifikasi, data pendaftaran dihapus permanen otomatis dan Anda harus daftar ulang.</li>
          <li>Periksa folder Spam atau Promosi pada email Anda.</li>
          <li>Pastikan penulisan alamat email sudah benar saat mendaftar.</li>
          <li>Tunggu beberapa saat lalu gunakan tombol kirim ulang di bawah.</li>
        </ul>
      </div>

      <div className="pt-4 border-t border-neutral-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-dark">
        <div>
          {timer > 0 ? (
            <span>
              Kirim ulang tautan dalam <strong className="font-ui tabular-nums text-brand-burgundy">{timer}s</strong>
            </span>
          ) : (
            <button
              type="button"
              disabled={isResending}
              onClick={() => void handleResend()}
              className="min-h-[44px] text-brand-burgundy hover:text-brand-dark-wine font-semibold inline-flex items-center gap-1 disabled:opacity-60"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>{isResending ? "Mengirim..." : "Kirim Ulang Email Verifikasi"}</span>
            </button>
          )}
        </div>

        <Link
          href="/masuk"
          className="min-h-[44px] inline-flex items-center gap-1.5 hover:text-brand-burgundy underline underline-offset-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Halaman Masuk</span>
        </Link>
      </div>
    </div>
  );
}

export default function EmailVerificationPage() {
  return (
    <Suspense fallback={<div className="flex justify-center p-12"><BrandLoader size="md" /></div>}>
      <EmailVerificationContent />
    </Suspense>
  );
}
