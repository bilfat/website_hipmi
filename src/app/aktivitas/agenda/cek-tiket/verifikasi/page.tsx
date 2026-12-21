"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

export default function TicketOTPVerificationPage() {
  return (
    <Suspense fallback={<BrandLoader message="Memuat verifikasi OTP..." />}>
      <TicketOTPContent />
    </Suspense>
  );
}

function TicketOTPContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nim = (searchParams.get("nim") || "").trim();

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [errorMsg, setErrorMsg] = useState("");
  const [cooldown, setCooldown] = useState(60);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  if (!nim) {
    return (
      <PublicShell>
        <div className="max-w-md mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-status-warning mx-auto" />
          <h1 className="font-display text-2xl font-bold text-wine-950">NIM Belum Diisi</h1>
          <p className="text-xs text-neutral-dark">
            Silakan masukkan NIM Anda terlebih dahulu untuk menerima kode OTP verifikasi.
          </p>
          <Link
            href="/aktivitas/agenda/cek-tiket"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            Kembali ke Pencarian Tiket
          </Link>
        </div>
      </PublicShell>
    );
  }

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "").slice(-1);
    const newOtp = [...otp];
    newOtp[index] = clean;
    setOtp(newOtp);

    if (clean && index < 5) {
      document.getElementById(`otp-input-${index + 1}`)?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      document.getElementById(`otp-input-${index - 1}`)?.focus();
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const fullOtp = otp.join("");
    if (!/^\d{6}$/.test(fullOtp)) {
      setErrorMsg("Harap masukkan 6 digit kode OTP secara lengkap.");
      return;
    }

    setIsVerifying(true);
    try {
      await apiFetch("/api/v1/ticketing/otp/verify", {
        method: "POST",
        body: { nim, otp: fullOtp },
      });
      router.push(`/aktivitas/agenda/cek-tiket/hasil?nim=${encodeURIComponent(nim)}`);
    } catch (err) {
      setErrorMsg(
        err instanceof ClientApiError
          ? err.message
          : "Kode OTP tidak valid atau telah kedaluwarsa.",
      );
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || isResending) return;
    setIsResending(true);
    setErrorMsg("");
    try {
      await apiFetch("/api/v1/ticketing/otp/request", {
        method: "POST",
        body: { nim },
      });
      setCooldown(60);
      setOtp(["", "", "", "", "", ""]);
    } catch (err) {
      setErrorMsg(err instanceof ClientApiError ? err.message : "Gagal mengirim ulang kode OTP.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-md mx-auto px-4 sm:px-6 space-y-8 pb-16">
        <Link
          href="/aktivitas/agenda/cek-tiket"
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Ubah NIM Pencarian</span>
        </Link>

        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-ui tabular-nums font-bold uppercase bg-wine-950/5 text-neutral-muted">
              Langkah 2 dari 3
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
            Verifikasi Kode OTP
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark">
            Jika NIM <strong className="font-ui tabular-nums text-wine-950">{nim}</strong> memiliki tiket terdaftar, kami telah mengirimkan kode OTP 6-digit ke email pendaftar Anda.
          </p>
        </div>

        <div className="p-4 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-floating space-y-6">
          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-lg bg-status-error-surface border border-status-error/25 text-xs text-status-error flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-6">
            <div className="flex justify-center gap-1.5 sm:gap-3">
              {otp.map((digit, idx) => (
                <input
                  key={idx}
                  id={`otp-input-${idx}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  aria-label={`Digit OTP ke-${idx + 1}`}
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  className="flex-1 min-w-0 max-w-12 h-12 sm:h-14 text-center font-ui tabular-nums text-lg sm:text-xl font-bold text-wine-950 bg-surface-white border border-neutral-border rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-burgundy"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full min-h-[48px] py-3.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card-hover transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{isVerifying ? "Memverifikasi..." : "Verifikasi & Lihat Tiket"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-neutral-border text-center">
            <button
              type="button"
              disabled={cooldown > 0 || isResending}
              onClick={handleResend}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-brand-burgundy hover:underline disabled:text-neutral-muted disabled:no-underline tabular-nums px-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {cooldown > 0
                  ? `Kirim Ulang Kode (${cooldown}s)`
                  : isResending
                    ? "Mengirim Ulang..."
                    : "Kirim Ulang Kode OTP"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
