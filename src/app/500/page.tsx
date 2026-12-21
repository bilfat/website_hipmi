"use client";

import Image from "next/image";
import Link from "next/link";
import { RotateCcw, Home } from "lucide-react";

export default function ServerErrorPage() {
  return (
    <div className="min-h-screen bg-surface-ivory flex items-center justify-center p-4 sm:p-6 text-center">
      <div className="max-w-md w-full p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-floating space-y-6">
        <div className="w-36 h-36 mx-auto relative rounded-2xl overflow-hidden flex items-center justify-center">
          <Image
            src="/assets/aessets_information/01-error.png"
            alt="Terjadi Kesalahan Sistem"
            width={140}
            height={140}
            className="object-contain"
            priority
          />
        </div>

        <div className="space-y-2">
          <span className="font-ui tabular-nums text-xs font-bold px-2.5 py-1 rounded-full bg-status-error-surface text-status-error border border-status-error/25">
            HTTP 500 • INTERNAL ERROR
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950 pt-2">
            Terjadi Kendala Sistem
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
            Terjadi gangguan teknis sementara pada layanan server. Demi keamanan dan integritas platform, rincian teknis mendalam tidak ditampilkan ke publik.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            href="/"
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow-sm transition-colors flex items-center justify-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Kembali ke Beranda</span>
          </Link>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-surface-ivory hover:bg-surface-soft-neutral text-neutral-black border border-neutral-border text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5 text-neutral-dark" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>
    </div>
  );
}
