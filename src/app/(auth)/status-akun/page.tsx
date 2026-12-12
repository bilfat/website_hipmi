"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import { Clock, AlertTriangle, ArrowRight, LogOut } from "lucide-react";

function AccountStatusContent() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status") || "verification_pending";
  const emailParam = searchParams.get("email") || "";
  const { currentUser } = useAppData();

  const resolvedStatus = currentUser?.account_status || statusParam;
  const isSuspended = resolvedStatus === "suspended" || resolvedStatus === "inactive";
  const displayEmail = currentUser?.email || emailParam;

  return (
    <div className="bg-surface-card border border-wine-950/10 rounded-3xl p-6 sm:p-10 shadow-xl backdrop-blur-md relative overflow-hidden">
      <div className="mb-6 flex items-center justify-center sm:justify-start">
        {isSuspended ? (
          <div className="w-14 h-14 rounded-2xl bg-red-100 border border-red-200 text-red-700 flex items-center justify-center shadow-inner">
            <AlertTriangle className="w-7 h-7" />
          </div>
        ) : (
          <div className="w-14 h-14 rounded-2xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shadow-inner">
            <Clock className="w-7 h-7" />
          </div>
        )}
      </div>

      <div className="space-y-2 mb-6">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
          {isSuspended ? "Akun Ditangguhkan" : "Verifikasi Akun Diperlukan"}
        </h1>
        <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
          {isSuspended
            ? "Akun Anda dinonaktifkan sementara oleh Administrator Sistem HIPMI PT Universitas Telkom. Akses ke menu Personal, Organisasi, dan Workspace dibatasi hingga akun diaktifkan kembali."
            : "Akun Anda belum menyelesaikan tahapan verifikasi alamat email atau masih menunggu aktivasi administratif."}
        </p>
      </div>

      {(currentUser || displayEmail) && (
        <div className="p-4 rounded-2xl bg-surface-ivory/90 border border-wine-950/10 space-y-2 text-xs text-neutral-dark mb-6">
          {currentUser?.name && (
            <div className="flex justify-between">
              <span className="text-neutral-light">Nama Akun:</span>
              <strong className="text-neutral-black">{currentUser.name}</strong>
            </div>
          )}
          {displayEmail && (
            <div className="flex justify-between">
              <span className="text-neutral-light">Email:</span>
              <span className="font-mono text-neutral-black">{displayEmail}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-neutral-light">Status Saat Ini:</span>
            <span
              className={`px-2 py-0.5 rounded font-mono uppercase text-[10px] font-bold ${
                isSuspended
                  ? "bg-red-100 text-red-800 border border-red-300"
                  : "bg-amber-100 text-amber-800 border border-amber-300"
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
            className="w-full py-3 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs sm:text-sm font-semibold tracking-wide shadow-md transition-all flex items-center justify-center gap-2"
          >
            <span>Buka Halaman Verifikasi Email</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}

        {isSuspended && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200/80 text-xs text-red-900 leading-relaxed">
            <p className="font-semibold mb-1">Butuh bantuan aktivasi kembali?</p>
            <p>Silakan hubungi Administrator Sistem HIPMI PT Universitas Telkom untuk verifikasi status akun Anda.</p>
          </div>
        )}

        <Link
          href="/masuk"
          className="w-full py-2.5 rounded-xl bg-surface-ivory hover:bg-neutral-light/20 text-neutral-black border border-wine-950/10 text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5 text-neutral-light" />
          <span>Kembali ke Halaman Masuk</span>
        </Link>
      </div>

      <div className="mt-8 pt-6 border-t border-wine-950/10 text-center">
        <Link
          href="/"
          className="text-xs text-neutral-dark hover:text-brand-burgundy underline underline-offset-2 transition-colors"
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
