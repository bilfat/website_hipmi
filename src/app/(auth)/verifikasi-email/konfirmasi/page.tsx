"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Award,
  MailCheck,
} from "lucide-react";

interface VerifyEmailResponse {
  verified: boolean;
  cadreVerified: boolean;
  memberId: string | null;
}

function ConfirmEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { clearAppDataCaches, refresh } = useAppData();

  const tokenHash = searchParams.get("token_hash") || "";
  const typeParam = (searchParams.get("type") || "signup") as
    | "signup"
    | "magiclink"
    | "email";
  const emailParam = searchParams.get("email") || "";

  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyEmailResponse | null>(null);

  const handleConfirmVerify = async () => {
    if (!tokenHash) {
      setErrorMsg("Tautan verifikasi tidak lengkap atau sudah tidak valid.");
      return;
    }

    setIsVerifying(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch<VerifyEmailResponse>("/api/v1/auth/verify-email", {
        method: "POST",
        body: {
          token_hash: tokenHash,
          type: typeParam === "magiclink" || typeParam === "email" ? typeParam : "signup",
        },
      });
      setResult(res);
      clearAppDataCaches();
      await refresh();
      setTimeout(() => {
        router.push("/personal/dashboard");
      }, 1800);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Gagal memverifikasi email. Tautan mungkin sudah kedaluwarsa.");
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="bg-surface-card border border-neutral-border rounded-xl sm:rounded-2xl p-5 sm:p-8 shadow-floating relative overflow-hidden">
      <div className="absolute top-0 right-0 w-56 h-56 bg-gold-400/10 rounded-full blur-2xl pointer-events-none" />

      {/* Dual Brand Logos */}
      <div className="flex items-center justify-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-lg bg-surface-white border border-gold-300/70 p-2 shadow-sm flex items-center justify-center">
          <Image
            src="/assets/assets_logo/logo_hipmi.png"
            alt="Logo HIPMI PT Telkom"
            width={36}
            height={36}
            className="object-contain"
          />
        </div>
        <div className="w-12 h-12 rounded-lg bg-surface-white border border-gold-300/70 p-2 shadow-sm flex items-center justify-center">
          <Image
            src="/assets/assets_logo/logo_ARTHAKARSA.PNG"
            alt="Logo Kabinet ARTHAKARSA"
            width={36}
            height={36}
            className="object-contain"
          />
        </div>
      </div>

      {result?.verified ? (
        <div role="status" className="text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-status-success-surface border border-emerald-200 text-status-success flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
              Email Berhasil Diverifikasi!
            </h1>
            <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
              Akun HIPMI CENTRAL Anda kini telah aktif. Anda sedang dialihkan ke Dasbor Pribadi...
            </p>
          </div>

          {result.cadreVerified && (
            <div className="p-4 rounded-xl bg-gold-50 border border-gold-300 text-left space-y-1.5">
              <div className="flex items-center gap-2 text-brand-burgundy font-bold text-xs uppercase tracking-wider">
                <Award className="w-4 h-4 text-gold-700" />
                <span>Status Kader Resmi Aktif Otomatis</span>
              </div>
              <p className="text-xs text-wine-950 leading-relaxed">
                NIM Anda cocok dengan Database Kader HIPMI PT Universitas Telkom.
                {result.memberId && (
                  <>
                    {" "}
                    Nomor e-KTA Anda:{" "}
                    <strong className="font-ui tabular-nums text-brand-burgundy">
                      {result.memberId}
                    </strong>
                    .
                  </>
                )}
              </p>
            </div>
          )}

          <Link
            href="/personal/dashboard"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card transition-colors"
          >
            <span>Masuk ke Dasbor Sekarang</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-50 border border-gold-300/70 text-brand-burgundy text-xs font-semibold">
              <MailCheck className="w-3.5 h-3.5 text-gold-700" />
              <span>Konfirmasi Verifikasi Email</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
              Pastikan Ini Anda
            </h1>
            <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
              Klik tombol di bawah ini untuk memastikan Anda adalah pemilik email berikut dan langsung mengaktifkan akun HIPMI CENTRAL Anda — tanpa perlu memasukkan kode. Tautan verifikasi berlaku selama <strong>30 menit</strong> sejak pendaftaran.
            </p>
          </div>

          {emailParam && (
            <div className="p-4 rounded-xl bg-surface-ivory border border-gold-300/60 text-center space-y-1">
              <span className="text-[11px] font-ui uppercase tracking-wider text-neutral-dark block">
                Alamat Email yang Diverifikasi
              </span>
              <strong className="text-sm sm:text-base font-semibold text-brand-burgundy break-all">
                {emailParam}
              </strong>
            </div>
          )}

          {!tokenHash && (
            <div role="alert" className="p-3.5 rounded-lg bg-status-warning-surface border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-status-warning shrink-0" />
              <span>
                Tautan verifikasi tidak ditemukan di URL. Buka kembali tautan langsung dari email yang dikirimkan oleh HIPMI CENTRAL.
              </span>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-lg bg-status-error-surface border border-status-error/25 text-status-error text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-status-error shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isVerifying || !tokenHash}
            onClick={() => void handleConfirmVerify()}
            className="w-full min-h-[48px] py-3.5 px-5 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine disabled:opacity-60 text-white text-xs sm:text-sm font-semibold tracking-wide shadow-card transition-all flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {isVerifying
                ? "Memverifikasi Email..."
                : "Ya, Ini Saya — Verifikasi Email Sekarang"}
            </span>
          </button>

          <div className="pt-4 border-t border-neutral-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-dark">
            <Link
              href={
                emailParam
                  ? `/verifikasi-email?email=${encodeURIComponent(emailParam)}`
                  : "/verifikasi-email"
              }
              className="min-h-[44px] inline-flex items-center text-brand-burgundy hover:underline font-medium"
            >
              Tautan kedaluwarsa? Kirim ulang email
            </Link>
            <Link href="/masuk" className="min-h-[44px] inline-flex items-center hover:text-brand-burgundy transition-colors">
              Kembali ke Halaman Masuk
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConfirmEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center p-12">
          <BrandLoader size="md" />
        </div>
      }
    >
      <ConfirmEmailContent />
    </Suspense>
  );
}
