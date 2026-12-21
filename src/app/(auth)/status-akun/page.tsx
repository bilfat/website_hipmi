"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import { Clock, AlertTriangle, ArrowRight, ArrowLeft } from "lucide-react";

function AccountStatusContent() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status") || "verification_pending";
  const emailParam = searchParams.get("email") || "";
  const { currentUser } = useAppData();

  const resolvedStatus = currentUser?.account_status || statusParam;
  const isSuspended = resolvedStatus === "suspended" || resolvedStatus === "inactive";
  const displayEmail = currentUser?.email || emailParam;

  return (
    <div className="bg-surface-card border border-neutral-border rounded-xl sm:rounded-2xl p-5 sm:p-8 shadow-floating relative overflow-hidden">
      <div className="mb-6 flex items-center justify-center sm:justify-start">
        {isSuspended ? (
          <div className="w-14 h-14 rounded-xl bg-status-error-surface border border-status-error/25 text-status-error flex items-center justify-center shadow-inner">
            <AlertTriangle className="w-7 h-7" />
          </div>
        ) : (
          <div className="w-14 h-14 rounded-xl bg-status-warning-surface border border-amber-200 text-status-warning flex items-center justify-center shadow-inner">
            <Clock className="w-7 h-7" />
          </div>
        )}
      </div>

      <div className="space-y-2 mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
          {isSuspended ? "Akun Ditangguhkan" : "Verifikasi Akun Diperlukan"}
        </h1>
        <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
          {isSuspended
            ? "Akun Anda dinonaktifkan sementara oleh Administrator Sistem HIPMI PT Universitas Telkom. Akses ke menu Personal, Organisasi, dan Workspace dibatasi hingga akun diaktifkan kembali."
            : "Akun Anda belum menyelesaikan tahapan verifikasi alamat email atau masih menunggu aktivasi administratif."}
        </p>
      </div>

      {(currentUser || displayEmail) && (
        <div className="p-4 rounded-xl bg-surface-ivory/90 border border-neutral-border space-y-2.5 text-xs text-neutral-dark mb-6">
          {currentUser?.name && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-neutral-muted shrink-0">Nama Akun:</span>
              <strong className="text-neutral-black min-w-0 break-words">{currentUser.name}</strong>
            </div>
          )}
          {displayEmail && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-neutral-muted shrink-0">Email:</span>
              <span className="font-ui text-neutral-black min-w-0 break-all">{displayEmail}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-neutral-muted shrink-0">Status Saat Ini:</span>
            <span
              className={`px-2 py-0.5 rounded font-ui uppercase text-[11px] font-bold ${
                isSuspended
                  ? "bg-status-error-surface text-status-error border border-status-error/25"
                  : "bg-status-warning-surface text-amber-800 border border-amber-300"
              }`}
            >
              {resolvedStatus}
            </span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {!isSuspended && (
          <Link
            href={`/verifikasi-email${displayEmail ? `?email=${encodeURIComponent(displayEmail)}` : ""}`}
            className="w-full min-h-[48px] py-3 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold tracking-wide shadow-card transition-all flex items-center justify-center gap-2"
          >
            <span>Buka Halaman Verifikasi Email</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}

        {isSuspended && (
          <div className="p-3.5 rounded-lg bg-status-error-surface border border-status-error/25 text-xs text-rose-950 leading-relaxed">
            <p className="font-semibold mb-1">Butuh bantuan aktivasi kembali?</p>
            <p>Silakan hubungi Administrator Sistem HIPMI PT Universitas Telkom untuk verifikasi status akun Anda.</p>
          </div>
        )}

        <Link
          href="/masuk"
          className="w-full min-h-[44px] py-2.5 rounded-lg bg-surface-ivory hover:bg-surface-soft-neutral text-neutral-black border border-neutral-border text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-neutral-muted" />
          <span>Kembali ke Halaman Masuk</span>
        </Link>
      </div>

      <div className="mt-8 pt-6 border-t border-neutral-border text-center">
        <Link
          href="/"
          className="min-h-[44px] inline-flex items-center text-xs text-neutral-dark hover:text-brand-burgundy underline underline-offset-2 transition-colors"
        >
          Kembali ke Halaman Beranda Utama
        </Link>
      </div>
    </div>
  );
}

export default function AccountStatusPage() {
  return (
    <Suspense fallback={<div className="flex justify-center p-12"><BrandLoader size="md" /></div>}>
      <AccountStatusContent />
    </Suspense>
  );
}
