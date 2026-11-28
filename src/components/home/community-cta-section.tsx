"use client";

import React from "react";
import Link from "next/link";
import { MessageSquareText, Handshake, ArrowRight, ShieldCheck, Sparkles, Search } from "lucide-react";

export const CommunityCtaSection: React.FC = () => {
  return (
    <section className="py-10 sm:py-20 lg:py-28 bg-surface-ivory/50 border-b border-wine-950/10 relative overflow-hidden">
      {/* Ambient background decoration */}
      <div className="absolute top-0 right-1/3 w-80 h-80 bg-gold-400/8 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-brand-burgundy/6 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-14 space-y-2 sm:space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-100/70 border border-gold-300 text-brand-burgundy text-[11px] sm:text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-gold-600" />
            <span>Layanan Publik &amp; Kolaborasi</span>
          </div>
          <h2 className="font-display text-2xl sm:text-4xl md:text-5xl font-extrabold text-neutral-black tracking-tight">
            Terhubung &amp; <span className="text-brand-burgundy italic">Berkolaborasi</span>
          </h2>
          <p className="font-ui text-xs sm:text-sm text-neutral-muted leading-relaxed">
            Sampaikan gagasan untuk kemajuan organisasi atau ajukan kerja sama publikasi dan kemitraan strategis bersama HIPMI PT Telkom University.
          </p>
        </div>

        {/* Dual Cards Grid (Compact on mobile, spacious on md+) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-8 max-w-5xl mx-auto">
          {/* Card 1: Kotak Suara */}
          <div className="p-4 sm:p-8 lg:p-10 rounded-2xl sm:rounded-3xl bg-white border border-brand-burgundy/15 shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col justify-between relative overflow-hidden group">
            <div className="absolute top-0 left-6 right-6 sm:left-8 sm:right-8 h-1 bg-gradient-to-r from-transparent via-brand-burgundy/40 to-transparent" />

            <div className="space-y-2.5 sm:space-y-4">
              <div className="flex items-center gap-3 sm:block sm:space-y-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-brand-burgundy/10 text-brand-burgundy flex items-center justify-center shrink-0">
                  <MessageSquareText className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>

                <div>
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold tracking-wider text-brand-burgundy uppercase block">
                    Saluran Aspirasi Terbuka
                  </span>
                  <h3 className="font-display text-base sm:text-2xl font-bold text-neutral-black sm:mt-1 leading-snug">
                    Kotak Suara Mahasiswa
                  </h3>
                </div>
              </div>

              <p className="font-ui text-xs sm:text-sm text-neutral-muted leading-relaxed text-pretty line-clamp-2 sm:line-clamp-none">
                Punya kritik, masukan, atau ide program kerja untuk Kabinet ARTHAKARSA? Kirim aspirasi Anda secara aman dan pantau status tindak lanjutnya melalui kode tiket unik.
              </p>
            </div>

            <div className="pt-3.5 mt-3.5 sm:pt-8 sm:mt-6 border-t border-brand-burgundy/10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
              <Link
                href="/kotak-suara"
                className="min-h-[40px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-brand-burgundy hover:bg-wine-950 text-white font-ui text-xs sm:text-sm font-semibold shadow-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:outline-none"
              >
                <span>Kirim Aspirasi</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </Link>

              <Link
                href="/kotak-suara?tab=track"
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-muted hover:text-brand-burgundy transition-colors focus-visible:underline focus-visible:outline-none"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Lacak Tiket</span>
              </Link>
            </div>
          </div>

          {/* Card 2: Media Partner & Kerjasama */}
          <div className="p-4 sm:p-8 lg:p-10 rounded-2xl sm:rounded-3xl bg-white border border-brand-burgundy/15 shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col justify-between relative overflow-hidden group">
            <div className="absolute top-0 left-6 right-6 sm:left-8 sm:right-8 h-1 bg-gradient-to-r from-transparent via-gold-400 to-transparent" />

            <div className="space-y-2.5 sm:space-y-4">
              <div className="flex items-center gap-3 sm:block sm:space-y-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gold-100 text-gold-800 flex items-center justify-center shrink-0">
                  <Handshake className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>

                <div>
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold tracking-wider text-brand-burgundy uppercase block">
                    Sinergi Ekosistem
                  </span>
                  <h3 className="font-display text-base sm:text-2xl font-bold text-neutral-black sm:mt-1 leading-snug">
                    Pengajuan Media Partner
                  </h3>
                </div>
              </div>

              <p className="font-ui text-xs sm:text-sm text-neutral-muted leading-relaxed text-pretty line-clamp-2 sm:line-clamp-none">
                Ajukan publikasi acara, kolaborasi konten, atau sponsorship bersama kanal media resmi HIPMI PT Telkom University tanpa birokrasi berbelit.
              </p>
            </div>

            <div className="pt-3.5 mt-3.5 sm:pt-8 sm:mt-6 border-t border-brand-burgundy/10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
              <Link
                href="/aktivitas/media-partner/ajukan"
                className="min-h-[40px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-gold-500 hover:bg-gold-400 text-wine-950 font-ui text-xs sm:text-sm font-bold shadow-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:outline-none"
              >
                <span>Ajukan Kemitraan</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </Link>

              <Link
                href="/aktivitas/media-partner/cek-status"
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-muted hover:text-gold-700 transition-colors focus-visible:underline focus-visible:outline-none"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Cek Status</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
