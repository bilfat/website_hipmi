import Link from "next/link";
import { ShieldAlert, ArrowLeft, Home } from "lucide-react";

export default function ForbiddenPage() {
  return (
    <div className="min-h-screen bg-surface-ivory flex items-center justify-center p-4 sm:p-6 text-center">
      <div className="max-w-md w-full p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-floating space-y-6">
        <div className="w-20 h-20 mx-auto rounded-2xl bg-status-error-surface border border-status-error/25 flex items-center justify-center text-status-error shadow-inner">
          <ShieldAlert className="w-10 h-10" />
        </div>

        <div className="space-y-2">
          <span className="font-ui tabular-nums text-xs font-bold px-2.5 py-1 rounded-full bg-status-error-surface text-status-error border border-status-error/25">
            HTTP 403 • FORBIDDEN!
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950 pt-2">
            Akses Ditolak
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
            Peran atau tingkat izin akun Anda saat ini tidak memiliki otorisasi untuk membuka modul atau halaman ini.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-surface-ivory/80 border border-neutral-border text-xs text-neutral-dark text-left space-y-2">
          <p className="font-semibold text-wine-950">Kemungkinan Penyebab:</p>
          <ul className="list-disc list-inside space-y-1 text-[11px] text-neutral-dark">
            <li>Akun mahasiswa biasa mencoba mengakses area organisasi atau admin.</li>
            <li>Akun pengurus tidak memiliki permission spesifik yang ditugaskan.</li>
            <li>Akun belum diverifikasi atau sedang dalam penangguhan.</li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            href="/personal/dashboard"
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow-sm transition-colors flex items-center justify-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Ke Dasbor</span>
          </Link>

          <Link
            href="/masuk"
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-gold-50 hover:bg-gold-100 text-brand-burgundy border border-gold-400/40 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-gold-700" />
            <span>Masuk dengan Akun Lain</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
