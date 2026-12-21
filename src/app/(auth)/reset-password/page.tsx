"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import {
  Lock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
} from "lucide-react";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash") || "";
  const emailParam = searchParams.get("email") || "";

  const [identityConfirmed, setIdentityConfirmed] = useState(!tokenHash);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg("Kata sandi baru minimal 8 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch("/api/v1/auth/reset-password", {
        method: "POST",
        body: {
          password: newPassword,
          ...(tokenHash ? { token_hash: tokenHash, type: "recovery" } : {}),
        },
      });
      setIsSuccess(true);
      setTimeout(() => {
        router.push("/masuk");
      }, 1500);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          "Gagal memperbarui kata sandi. Pastikan Anda membuka halaman ini dari tautan email pemulihan."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-card border border-neutral-border rounded-xl sm:rounded-2xl p-5 sm:p-8 shadow-floating relative overflow-hidden">
      <div className="flex items-center justify-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-lg bg-surface-white border border-gold-300/70 p-2 shadow-sm flex items-center justify-center">
          <Image
            src="/assets/assets_logo/logo_hipmi.png"
            alt="Logo HIPMI PT Telkom"
            width={32}
            height={32}
            className="object-contain"
          />
        </div>
        <div className="w-11 h-11 rounded-lg bg-surface-white border border-gold-300/70 p-2 shadow-sm flex items-center justify-center">
          <Image
            src="/assets/assets_logo/logo_ARTHAKARSA.PNG"
            alt="Logo Kabinet ARTHAKARSA"
            width={32}
            height={32}
            className="object-contain"
          />
        </div>
      </div>

      {!identityConfirmed ? (
        <div className="space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-50 border border-gold-200/60 text-gold-900 text-xs font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-gold-700" />
              <span>Konfirmasi Reset Kata Sandi</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
              Pastikan Ini Anda
            </h1>
            <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
              Konfirmasikan bahwa Anda meminta pengaturan ulang kata sandi untuk akun berikut sebelum membuat kata sandi baru.
            </p>
          </div>

          {emailParam && (
            <div className="p-4 rounded-xl bg-surface-ivory border border-gold-300/60 text-center space-y-1">
              <span className="text-[11px] font-ui uppercase tracking-wider text-neutral-dark block">
                Akun Email
              </span>
              <strong className="text-sm sm:text-base font-semibold text-brand-burgundy break-all">
                {emailParam}
              </strong>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIdentityConfirmed(true)}
            className="w-full min-h-[48px] py-3.5 px-5 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold tracking-wide shadow-card transition-all flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Ya, Ini Saya — Lanjut Buat Kata Sandi Baru</span>
          </button>

          <div className="pt-4 border-t border-neutral-border text-center">
            <Link
              href="/masuk"
              className="min-h-[44px] inline-flex items-center text-xs text-neutral-dark hover:text-brand-burgundy font-medium transition-colors"
            >
              Bukan Anda? Batalkan &amp; Kembali ke Halaman Masuk
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-2 mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-50 border border-gold-200/60 text-gold-900 text-xs font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-gold-700" />
              <span>Atur Ulang Kata Sandi</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
              Buat Kata Sandi Baru
            </h1>
            <p className="text-xs sm:text-sm text-neutral-dark">
              Masukkan kata sandi baru minimal 8 karakter untuk mengamankan akun{" "}
              {emailParam ? <strong className="text-brand-burgundy break-all">{emailParam}</strong> : "HIPMI CENTRAL Anda"}.
            </p>
          </div>

          {isSuccess && (
            <div role="status" className="mb-6 p-4 rounded-lg bg-status-success-surface border border-emerald-200 text-emerald-800 text-xs flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-status-success flex-shrink-0" />
              <div>
                <p className="font-semibold text-sm">Kata Sandi Berhasil Diperbarui!</p>
                <p className="text-emerald-700">Mengalihkan ke halaman masuk...</p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="mb-6 p-3.5 rounded-lg bg-status-error-surface border border-status-error/25 text-status-error text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-status-error flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="reset-password" className="block text-xs font-medium text-neutral-black mb-1.5">
                Kata Sandi Baru
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-muted">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-1 focus:ring-brand-burgundy"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reset-confirm" className="block text-xs font-medium text-neutral-black mb-1.5">
                Konfirmasi Kata Sandi Baru
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-muted">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="reset-confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-1 focus:ring-brand-burgundy"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSuccess || isSubmitting}
              className="w-full min-h-[48px] py-3 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine disabled:opacity-60 text-white text-xs sm:text-sm font-semibold tracking-wide shadow-card transition-all flex items-center justify-center gap-2 group mt-2"
            >
              <span>{isSubmitting ? "Menyimpan..." : "Simpan Kata Sandi Baru"}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-neutral-border text-center">
            <Link
              href="/masuk"
              className="min-h-[44px] inline-flex items-center text-xs text-neutral-dark hover:text-brand-burgundy font-medium transition-colors"
            >
              Batal &amp; Kembali ke Halaman Masuk
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center p-12">
          <BrandLoader size="md" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
