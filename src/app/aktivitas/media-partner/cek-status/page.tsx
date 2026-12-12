"use client";

import { Suspense, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { BrandLoader } from "@/components/ui/brand-loader";
import { Search, ArrowLeft, Mail, AlertCircle } from "lucide-react";

interface TrackedMedpartResult {
  tracking_code: string;
  applicant_name: string;
  organization: string;
  event_name: string;
  package_type: string;
  package_name_snapshot: string;
  amount: number;
  requested_publish_date: string;
  status: string;
  reviewer_notes: string | null;
  published_at: string | null;
  created_at: string;
}

const STATUS_LABELS: Record<string, string> = {
  submitted: "Diajukan",
  payment_pending: "Menunggu Pembayaran",
  payment_verified: "Pembayaran Terverifikasi",
  pending_review: "Sedang Ditinjau",
  revision_needed: "Perlu Revisi",
  approved: "Disetujui",
  published: "Sudah Tayang",
  rejected: "Ditolak",
};

function CheckMedpartContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";
  const initialEmail = searchParams.get("email") || "";

  const [trackingCode, setTrackingCode] = useState(initialCode);
  const [contactEmail, setContactEmail] = useState(initialEmail);
  const [result, setResult] = useState<TrackedMedpartResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const performTrack = async (code: string, email: string) => {
    const cleanCode = code.trim();
    const cleanEmail = email.trim();
    if (!cleanCode || !cleanEmail) return;

    setIsLoading(true);
    setErrorMsg(null);
    setHasSearched(true);

    try {
      const res = await apiFetch<{ submission: TrackedMedpartResult }>(
        `/api/v1/medpart/track?code=${encodeURIComponent(cleanCode)}&email=${encodeURIComponent(cleanEmail)}`,
      );
      setResult(res.submission);
    } catch (err) {
      setResult(null);
      if (err instanceof ClientApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Gagal memeriksa status pengajuan media partner.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode && initialEmail) {
      void performTrack(initialCode, initialEmail);
    }
  }, [initialCode, initialEmail]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performTrack(trackingCode, contactEmail);
  };

  return (
    <div className="max-w-3xl mx-auto px-6 space-y-8">
      <Link
        href="/aktivitas/media-partner"
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Informasi Media Partner</span>
      </Link>

      <div className="p-8 rounded-3xl bg-surface-card border border-wine-950/10 shadow-xl space-y-6">
        <div className="space-y-2">
          <span className="text-xs uppercase font-mono font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
            Pelacakan Status
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
            Cek Status Pengajuan Media Partner
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
            Masukkan kode tracking unik dan email PIC pendaftar untuk memverifikasi kepemilikan pengajuan Anda.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                placeholder="Kode Tracking (mis. MP-A1B2C3D4)"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-surface-ivory border border-neutral-light/40 text-xs sm:text-sm font-mono font-bold text-brand-burgundy placeholder-neutral-light/70 focus:outline-none focus:border-brand-burgundy"
              />
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Email PIC saat mengajukan"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-surface-ivory border border-neutral-light/40 text-xs sm:text-sm text-neutral-black placeholder-neutral-light/70 focus:outline-none focus:border-brand-burgundy"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white font-semibold text-xs sm:text-sm transition-colors shadow"
          >
            {isLoading ? "Memeriksa..." : "Lacak Pengajuan"}
          </button>
        </form>
      </div>

      {hasSearched && !isLoading && (
        <div className="space-y-6">
          {!result ? (
            <div className="p-8 rounded-3xl bg-surface-card border border-red-200 text-center space-y-2 text-xs text-red-800">
              <AlertCircle className="w-6 h-6 text-red-600 mx-auto" />
              <p className="font-semibold text-sm">Pengajuan Tidak Ditemukan</p>
              <p>{errorMsg || "Mohon periksa kembali kode tracking dan email PIC yang Anda masukkan."}</p>
            </div>
          ) : (
            <div className="p-8 rounded-3xl bg-surface-card border border-gold-500/40 shadow-xl space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-wine-950/10">
                <div>
                  <span className="font-mono text-xs font-bold text-brand-burgundy px-2.5 py-0.5 rounded-full bg-gold-50 border border-gold-300">
                    {result.tracking_code}
                  </span>
                  <h2 className="font-serif text-2xl font-bold text-wine-950 mt-1">
                    {result.event_name}
                  </h2>
                  <p className="text-xs text-neutral-light mt-0.5">
                    Pemohon: <strong className="text-neutral-black">{result.applicant_name}</strong> ({result.organization})
                  </p>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono font-bold uppercase ${
                    result.status === "published"
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : result.status === "approved" || result.status === "payment_verified"
                      ? "bg-blue-100 text-blue-800 border border-blue-300"
                      : result.status === "revision_needed" || result.status === "payment_pending"
                      ? "bg-amber-100 text-amber-800 border border-amber-300"
                      : result.status === "rejected"
                      ? "bg-red-100 text-red-800 border border-red-300"
                      : "bg-surface-ivory text-neutral-dark border"
                  }`}
                >
                  {STATUS_LABELS[result.status] ?? result.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-surface-ivory border border-wine-950/10 space-y-1">
                  <span className="text-neutral-light block">Paket:</span>
                  <strong className="text-wine-950 text-sm">{result.package_name_snapshot}</strong>
                </div>

                <div className="p-4 rounded-2xl bg-surface-ivory border border-wine-950/10 space-y-1">
                  <span className="text-neutral-light block">Biaya:</span>
                  <strong className="text-wine-950 text-sm font-mono">
                    {result.amount === 0 ? "Gratis" : `Rp ${result.amount.toLocaleString("id-ID")}`}
                  </strong>
                </div>

                <div className="p-4 rounded-2xl bg-surface-ivory border border-wine-950/10 space-y-1">
                  <span className="text-neutral-light block">Jadwal Diminta:</span>
                  <strong className="text-wine-950 text-sm font-mono">{result.requested_publish_date}</strong>
                </div>
              </div>

              {result.reviewer_notes && (
                <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-300/60 space-y-1 text-xs text-amber-950">
                  <strong className="block text-amber-900 font-semibold">Catatan dari Redaksi Medkom:</strong>
                  <p className="leading-relaxed">{result.reviewer_notes}</p>
                </div>
              )}

              <div className="pt-4 border-t border-wine-950/10 flex justify-between items-center text-xs">
                <span className="text-neutral-light">
                  Diajukan pada: {new Date(result.created_at).toLocaleDateString("id-ID")}
                </span>

                <Link
                  href="/aktivitas/media-partner"
                  className="font-semibold text-brand-burgundy hover:text-brand-darkWine"
                >
                  Kembali ke Info Medpart
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CheckMedpartStatusPage() {
  return (
    <PublicShell>
      <Suspense fallback={<div className="flex justify-center p-12"><BrandLoader size="md" /></div>}>
        <CheckMedpartContent />
      </Suspense>
    </PublicShell>
  );
}
