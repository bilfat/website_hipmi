"use client";

import { useState } from "react";
import Link from "next/link";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { KeyRound, ArrowRight, ArrowLeft, Mail, AlertCircle, CheckCircle2 } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSent(false);
    setIsSubmitting(true);

    try {
      await apiFetch("/api/v1/auth/forgot-password", {
        method: "POST",
        body: { email: email.trim() },
      });
      setSent(true);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Gagal mengirim tautan pemulihan. Silakan coba lagi.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-card border border-neutral-border rounded-xl sm:rounded-2xl p-5 sm:p-8 shadow-floating relative overflow-hidden">
      <div className="space-y-2 mb-8">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-50 border border-gold-200/60 text-gold-900 text-xs font-semibold">
          <KeyRound className="w-3.5 h-3.5 text-gold-700" />
          <span>Pemulihan Kata Sandi</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
          Lupa Kata Sandi?
        </h1>
        <p className="text-xs sm:text-sm text-neutral-dark">
          Masukkan alamat email akun Anda. Jika terdaftar, kami akan mengirimkan tautan pemulihan kata sandi ke email tersebut.
        </p>
      </div>

      {sent && (
        <div role="status" className="mb-6 p-4 rounded-lg bg-status-success-surface border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-status-success flex-shrink-0 mt-0.5" />
          <span>
            Jika email <strong>{email}</strong> terdaftar, tautan atur ulang kata sandi telah dikirimkan. Periksa kotak masuk atau folder spam Anda.
          </span>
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
          <label htmlFor="forgot-email" className="block text-xs font-medium text-neutral-black mb-1.5">
            Email Akun Terdaftar
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-muted">
              <Mail className="w-4 h-4" />
            </div>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-1 focus:ring-brand-burgundy"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-[48px] py-3 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine disabled:opacity-60 text-white text-xs sm:text-sm font-semibold tracking-wide shadow-card transition-all flex items-center justify-center gap-2 group mt-2"
        >
          <span>{isSubmitting ? "Mengirim Tautan..." : "Kirim Tautan Pemulihan"}</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </form>

      <div className="mt-8 pt-6 border-t border-neutral-border text-center">
        <Link
          href="/masuk"
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy font-medium transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Halaman Masuk</span>
        </Link>
      </div>
    </div>
  );
}
