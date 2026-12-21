import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DecorativeLines } from "@/components/ui/decorative-lines";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-surface-ivory text-neutral-black relative flex flex-col justify-between overflow-hidden">
      {/* Decorative Lines & Radial Glow */}
      <DecorativeLines variant="contour" className="inset-0 w-full h-full opacity-40" />
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-brand-burgundy/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-gold-400/15 rounded-full blur-3xl pointer-events-none" />

      {/* Top Bar with Brand Link */}
      <header className="relative z-10 px-4 py-4 sm:px-6 md:px-12 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="min-h-[44px] flex items-center gap-2.5 sm:gap-3 group transition-transform hover:scale-[1.02]"
        >
          <div className="w-10 h-10 relative rounded-lg overflow-hidden shadow-sm border border-gold-500/30 bg-surface-ivory flex items-center justify-center shrink-0">
            <Image
              src="/assets/assets_logo/logo_hipmi.png"
              alt="Logo HIPMI PT Telkom"
              width={34}
              height={34}
              className="object-contain"
              priority
            />
          </div>
          <div className="flex flex-col">
            <span className="font-display font-bold text-sm text-wine-950 tracking-wider leading-tight">
              HIPMI CENTRAL
            </span>
            <span className="text-[11px] text-neutral-dark tracking-wider uppercase font-medium leading-tight">
              ARTHAKARSA 2026/2027
            </span>
          </div>
        </Link>

        <Link
          href="/"
          className="min-h-[44px] text-xs font-medium text-neutral-dark hover:text-wine-950 flex items-center gap-1.5 px-3 py-2 rounded-full hover:bg-wine-950/5 transition-colors border border-transparent hover:border-wine-900/10 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Kembali ke Beranda</span>
          <span className="sm:hidden">Beranda</span>
        </Link>
      </header>

      {/* Center Auth Card Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:px-6 md:p-8">
        <div className="w-full max-w-xl">
          {children}
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="relative z-10 py-4 px-4 sm:px-6 text-center text-[11px] text-neutral-muted border-t border-wine-950/5">
        <p>
          © 2026 HIPMI PT Universitas Telkom • Kabinet ARTHAKARSA • Platform Pengelolaan Organisasi Terpadu
        </p>
      </footer>
    </div>
  );
}
