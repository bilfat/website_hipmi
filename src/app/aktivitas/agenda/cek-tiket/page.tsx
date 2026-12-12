"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { ArrowLeft, ArrowRight, Search, ShieldCheck, KeyRound } from "lucide-react";

export default function CheckTicketLookupPage() {
  const router = useRouter();

  const [nim, setNim] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const cleanNim = nim.trim();
    if (!cleanNim) {
      setErrorMsg("Harap masukkan Nomor Induk Mahasiswa (NIM).");
      return;
    }

    setIsSubmitting(true);
    try {
      await apiFetch("/api/v1/ticketing/otp/request", {
        method: "POST",
        body: { nim: cleanNim },
      });
      router.push(`/aktivitas/agenda/cek-tiket/verifikasi?nim=${encodeURIComponent(cleanNim)}`);
    } catch (err) {
      setErrorMsg(
        err instanceof ClientApiError
          ? err.message
          : "Gagal mengirim kode OTP. Silakan coba lagi.",
      );
      setIsSubmitting(false);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-xl mx-auto px-6 space-y-8 pb-16">
        {/* Navigation Breadcrumb */}
        <Link
          href="/aktivitas/agenda"
          className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Katalog Agenda</span>
        </Link>

        {/* Header Section */}
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-wine-950/5 text-neutral-light">
              Langkah 1 dari 3
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-wine-950">
            Cek Status & Unduh E-Tiket
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark max-w-md mx-auto">
            Masukkan Nomor Induk Mahasiswa (NIM) Telkom University yang Anda gunakan saat mendaftar agenda HIPMI.
          </p>
        </div>

        {/* Privacy Info Alert */}
        <div className="p-4 rounded-2xl bg-surface-card border border-wine-950/10 shadow-sm flex items-start gap-3 text-xs text-neutral-dark">
          <ShieldCheck className="w-5 h-5 text-brand-burgundy shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Perlindungan Privasi:</strong> Untuk menjaga kerahasiaan kepemilikan tiket, sistem akan meminta verifikasi kode OTP 6-digit yang dikirimkan ke email terdaftar sebelum menampilkan tiket Anda.
          </p>
        </div>

        {/* Form Card */}
        <div className="p-6 sm:p-8 rounded-3xl bg-surface-card border border-wine-950/10 shadow-xl space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-wine-950">
                Nomor Induk Mahasiswa (NIM)
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={nim}
                  onChange={(e) => setNim(e.target.value)}
                  placeholder="Contoh: 1301213001"
                  className="w-full pl-11 pr-4 py-3 rounded-xl bg-white border border-wine-950/15 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/30 text-sm text-wine-950 font-mono tracking-wider"
                />
                <Search className="w-5 h-5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs sm:text-sm font-semibold shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{isSubmitting ? "Mengirimkan Kode..." : "Minta Kode OTP Verifikasi"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </PublicShell>
  );
}
