"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiFetch, ClientApiError, sanitizeNextPath } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import {
  deriveLoginRoleLabel,
  readSavedAccounts,
  removeSavedAccount,
  saveLoggedInAccount,
  type SavedDeviceAccount,
} from "@/lib/client/saved-accounts";
import { BrandLoader } from "@/components/ui/brand-loader";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";

interface LoginResponse {
  user: { id: string; email: string };
  profile: {
    id: string;
    name?: string;
    full_name?: string;
    avatar_url?: string | null;
    is_system_admin?: boolean;
    account_status?: string;
  };
  permissions?: {
    isSystemAdmin?: boolean;
    orgRoleProfile?: string;
  };
  default_dashboard?: string;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const verifiedNotice = searchParams.get("verified");
  const nextParam = searchParams.get("next");

  const { clearAppDataCaches, refresh } = useAppData();
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>([]);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSavedAccounts(readSavedAccounts());
  }, []);

  const normalizedEmail = email.trim().toLowerCase();

  const handleSelectSavedAccount = (acc: SavedDeviceAccount) => {
    setEmail(acc.email);
    setPassword("");
    setErrorMsg(null);
    setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 30);
  };

  const handleForgetAccount = (accEmail: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = removeSavedAccount(accEmail);
    setSavedAccounts(updated);
    if (normalizedEmail === accEmail.toLowerCase()) {
      setEmail("");
      setPassword("");
    }
  };

  const handleUseAnotherAccount = () => {
    setEmail("");
    setPassword("");
    setErrorMsg(null);
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 30);
  };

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

      if (rememberDevice) {
        const displayName =
          result.profile?.full_name ||
          result.profile?.name ||
          result.user?.email ||
          email.trim();
        const updatedAccounts = saveLoggedInAccount({
          email: result.user?.email || email.trim(),
          name: displayName,
          avatarUrl: result.profile?.avatar_url ?? null,
          roleLabel: deriveLoginRoleLabel(result.permissions, result.profile),
        });
        setSavedAccounts(updatedAccounts);
      }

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

      <div className="space-y-2 mb-6">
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

      {savedAccounts.length > 0 && (
        <div className="mb-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-wine-950">
              Akun Tersimpan di Perangkat Ini ({savedAccounts.length})
            </span>
            {normalizedEmail && (
              <button
                type="button"
                onClick={handleUseAnotherAccount}
                className="text-[11px] font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                <span>Gunakan Akun Lain</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
            {savedAccounts.map((acc) => {
              const isSelected = normalizedEmail === acc.email;
              return (
                <div
                  key={acc.email}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all ${
                    isSelected
                      ? "bg-[#F8EFF1] border-brand-burgundy shadow-sm"
                      : "bg-surface-ivory/75 border-neutral-border hover:border-brand-burgundy/40 hover:bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSavedAccount(acc)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <UserAvatar
                      src={acc.avatarUrl}
                      name={acc.name}
                      className="w-9 h-9 rounded-full shrink-0"
                      textClassName="text-xs font-display"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <strong className="text-xs sm:text-sm font-semibold text-wine-950 truncate">
                          {acc.name}
                        </strong>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-neutral-border text-brand-burgundy shrink-0">
                          {acc.roleLabel}
                        </span>
                      </div>
                      <span className="block text-[11px] text-neutral-dark truncate">
                        {acc.email}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleForgetAccount(acc.email, e)}
                    title="Hapus akun dari perangkat ini"
                    aria-label={`Hapus ${acc.email} dari perangkat ini`}
                    className="min-h-[34px] min-w-[34px] rounded-full text-neutral-muted hover:text-status-error hover:bg-rose-50 inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
              ref={emailInputRef}
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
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
              ref={passwordInputRef}
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan sandi / pilih autofill HP"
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

        <label className="flex items-center gap-2 text-xs text-neutral-dark cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            className="w-4 h-4 rounded border-neutral-border text-brand-burgundy focus:ring-brand-burgundy accent-[#6B1D2F]"
          />
          <span>Simpan akun ini di daftar login cepat perangkat</span>
        </label>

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
