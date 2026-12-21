"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiFetch, ClientApiError, sanitizeNextPath } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck, AlertCircle, CheckCircle2 } from "lucide-react";

interface LoginResponse {
  user: { id: string; email: string };
  profile: {
    id: string;
    is_system_admin?: boolean;
    account_status?: string;
  };
  default_dashboard?: string;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const verifiedNotice = searchParams.get("verified");
  const nextParam = searchParams.get("next");

  const { clearAppDataCaches, refresh } = useAppData();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg("Harap masukkan email dan kata sandi Anda.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiFetch<LoginResponse>("/api/v1/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      clearAppDataCaches();
      await refresh();

      if (nextParam) {
        router.push(sanitizeNextPath(nextParam, result.default_dashboard ?? "/personal/dashboard"));
      } else if (result.default_dashboard) {
        router.push(result.default_dashboard);
      } else if (result.profile?.is_system_admin) {
        router.push("/admin/cabinets");
      } else {
        router.push("/personal/dashboard");
      }
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (
          err.code === "ACCOUNT_VERIFICATION_PENDING" ||
          err.code === "EMAIL_NOT_CONFIRMED" ||
          err.code === "EMAIL_NOT_VERIFIED"
        ) {
          router.push(`/verifikasi-email?email=${encodeURIComponent(email.trim())}`);
          return;
        }
        if (err.code === "ACCOUNT_INACTIVE") {
          router.push(`/status-akun?status=inactive&email=${encodeURIComponent(email.trim())}`);
          return;
        }
        if (err.code === "ACCOUNT_SUSPENDED") {
          router.push(`/status-akun?status=suspended&email=${encodeURIComponent(email.trim())}`);
          return;
        }
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Gagal masuk ke akun. Silakan coba lagi.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-card border border-neutral-border rounded-xl sm:rounded-2xl p-5 sm:p-8 shadow-floating relative overflow-hidden">
      <div className="hidden sm:block absolute top-0 right-0 w-64 h-64 bg-gold-400/10 rounded-full blur-2xl pointer-events-none" />

      <div className="space-y-2 mb-8">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-blush-mist border border-brand-burgundy/20 text-brand-burgundy text-xs font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-brand-burgundy" />
          <span>Autentikasi Akun</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
          Masuk ke HIPMI CENTRAL
        </h1>
        <p className="text-xs sm:text-sm text-neutral-dark">
          Gunakan akun mahasiswa, kader, atau pengurus kabinet Anda untuk melanjutkan.
        </p>
      </div>

      {verifiedNotice && (
        <div role="status" className="mb-6 p-3.5 rounded-lg bg-status-success-surface border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-status-success flex-shrink-0" />
          <span>Email Anda telah berhasil diverifikasi! Silakan masuk dengan kata sandi Anda.</span>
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
          <label htmlFor="login-email" className="block text-xs font-medium text-neutral-black mb-1.5">
            Email Terdaftar
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-muted">
              <Mail className="w-4 h-4" />
            </div>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-1 focus:ring-brand-burgundy transition-all"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="block text-xs font-medium text-neutral-black">
              Kata Sandi
            </label>
            <Link
              href="/lupa-password"
              className="min-h-[44px] sm:min-h-0 inline-flex items-center text-xs text-brand-burgundy hover:text-brand-dark-wine font-medium transition-colors"
            >
              Lupa sandi?
            </Link>
          </div>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-muted">
              <Lock className="w-4 h-4" />
            </div>
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-1 focus:ring-brand-burgundy transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-pressed={showPassword}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute inset-y-0 right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-muted hover:text-neutral-dark"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-[48px] py-3 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine disabled:opacity-60 text-white text-xs sm:text-sm font-semibold tracking-wide shadow-card transition-all flex items-center justify-center gap-2 group mt-2"
        >
          <span>{isSubmitting ? "Memproses Autentikasi..." : "Masuk ke Akun"}</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </form>

      <div className="mt-6 pt-4 border-t border-neutral-border text-center">
        <p className="text-xs text-neutral-dark">
          Belum memiliki akun mahasiswa?{" "}
          <Link
            href="/daftar"
            className="min-h-[44px] inline-flex items-center font-semibold text-brand-burgundy hover:text-brand-dark-wine underline underline-offset-2 ml-1"
          >
            Daftar Sekarang
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex justify-center p-12"><BrandLoader size="md" /></div>}>
      <LoginContent />
    </Suspense>
  );
}
