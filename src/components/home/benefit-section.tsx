"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface BenefitPoster {
  id: string;
  category: string;
  title: string;
  description: string;
  highlights: string;
  imageSrc: string;
  imageAlt: string;
  ctaLabel: string;
  ctaHref: string;
}

const BENEFIT_POSTERS: BenefitPoster[] = [
  {
    id: "b-01",
    category: "Mentoring 1-on-1",
    title: "Dibimbing langsung menjadi pengusaha berdaya saing.",
    description:
      "Belajar dari praktisi bisnis dan CEO alumni HIPMI—dari validasi produk siap jual (MVP), strategi harga, hingga arus kas.",
    highlights: "Kurikulum MVP · Mentor Beromzet · Studi Kasus",
    imageSrc: "/assets/benefits/banner-mentoring.jpg",
    imageAlt:
      "Sesi konsultasi bisnis 1-on-1 antara pendiri startup mahasiswa dengan mentor CEO HIPMI",
    ctaLabel: "Lihat Agenda Terkini",
    ctaHref: "/aktivitas/agenda",
  },
  {
    id: "b-02",
    category: "Jejaring Nasional",
    title: "Akses relasi bisnis & forum investor tanpa batas.",
    description:
      "Gerbang menuju ekosistem wirausaha mahasiswa terbesar dari BPC Kab. Bandung, BPD Jabar, hingga BPP HIPMI se-Indonesia.",
    highlights: "Business Matching · Supply Chain · Temu Investor",
    imageSrc: "/assets/benefits/banner-network.jpg",
    imageAlt:
      "Diskusi meja bundar antar pengelola bisnis muda dan investor dalam forum HIPMI",
    ctaLabel: "Jelajahi Struktur Kabinet",
    ctaHref: "/organisasi/kabinet",
  },
  {
    id: "b-03",
    category: "Scale Up & Legalitas",
    title: "Kembangkan omzet, etalase digital, dan izin resmi.",
    description:
      "Naikkan skala pasar lewat etalase prioritas HIPMI CENTRAL, panggung expo tahunan, pendampingan NIB/HAKI, dan akses modal.",
    highlights: "Etalase Prioritas · NIB & HAKI · Panggung Expo",
    imageSrc: "/assets/benefits/banner-scaling.jpg",
    imageAlt:
      "Etalase produk unggulan merek kader HIPMI di panggung pameran dan galeri bisnis",
    ctaLabel: "Jelajahi Etalase Bisnis",
    ctaHref: "/karya-kader/bisnis",
  },
];

function HorizontalBenefitCard({
  poster,
  tabbable,
}: {
  poster: BenefitPoster;
  tabbable: boolean;
}) {
  return (
    <article className="w-[min(85vw,300px)] sm:w-[460px] lg:w-[540px] shrink-0 rounded-xl bg-brand-deep-wine-panel border border-brand-antique-gold/20 overflow-hidden flex flex-row items-stretch">
      {/* Left: Editorial Visual */}
      <div className="relative w-[110px] sm:w-[190px] lg:w-[220px] shrink-0 overflow-hidden bg-brand-deep-wine border-r border-brand-antique-gold/15">
        <Image
          src={poster.imageSrc}
          alt={poster.imageAlt}
          fill
          sizes="(max-width: 640px) 110px, (max-width: 1024px) 190px, 220px"
          className="object-cover"
        />
      </div>

      {/* Right: Typography beside Image */}
      <div className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between gap-2.5 sm:gap-4">
        <div className="space-y-1.5 sm:space-y-2">
          <p className="font-ui text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-antique-gold">
            {poster.category}
          </p>
          <h3 className="font-display font-bold text-sm sm:text-lg lg:text-xl leading-snug tracking-[-0.015em] text-surface-warm-ivory">
            {poster.title}
          </h3>
          <p className="font-ui text-[11px] sm:text-xs lg:text-sm leading-relaxed text-neutral-stroke-soft/85 line-clamp-3 sm:line-clamp-none">
            {poster.description}
          </p>
        </div>

        <div className="pt-2 sm:pt-3 border-t border-surface-warm-ivory/10 flex flex-col gap-1">
          <p className="hidden sm:block font-ui text-[11px] text-neutral-stroke-soft/75">
            {poster.highlights}
          </p>
          <Link
            href={poster.ctaHref}
            tabIndex={tabbable ? undefined : -1}
            className="group/cta inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-brand-antique-gold hover:text-surface-warm-ivory underline underline-offset-4 w-fit min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-antique-gold/80 rounded transition-colors"
          >
            <span>{poster.ctaLabel}</span>
            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform duration-200 group-hover/cta:translate-x-1" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export const BenefitSection: React.FC = () => {
  return (
    <section
      aria-labelledby="benefit-section-heading"
      className="relative w-full py-12 sm:py-20 lg:py-24 bg-brand-deep-wine text-surface-warm-ivory overflow-hidden border-b border-brand-antique-gold/15"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        {/* Clean Editorial Header */}
        <div className="border-b border-surface-warm-ivory/10 pb-5 sm:pb-6">
          <div className="space-y-2.5 max-w-2xl">
            <h2
              id="benefit-section-heading"
              className="font-display text-xl sm:text-3xl lg:text-[2rem] font-extrabold text-surface-warm-ivory tracking-[-0.02em] leading-snug"
            >
              3 Keuntungan Utama{" "}
              <br className="sm:hidden" />
              <span className="text-brand-antique-gold italic font-bold">
                Bergabung di HIPMI
              </span>
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-stroke-soft/85 leading-relaxed max-w-[58ch]">
              Inkubator dan akselerator terpadu untuk fondasi bisnis, jejaring
              nasional, dan pendampingan legalitas kader.
            </p>
          </div>
        </div>
      </div>

      {/* Continuous Portfolio Marquee Stage (3 cards per cycle, side-by-side layout) */}
      <div
        role="region"
        aria-label="Galeri 3 keuntungan utama bergabung dengan HIPMI"
        className="relative mt-7 sm:mt-10 overflow-hidden motion-reduce:overflow-x-auto no-scrollbar"
      >
        {/* Soft edge gradient masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 z-10 w-16 lg:w-28 bg-gradient-to-r from-brand-deep-wine to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 z-10 w-16 lg:w-28 bg-gradient-to-l from-brand-deep-wine to-transparent"
        />

        <div className="benefit-marquee-track motion-reduce:px-4 motion-reduce:sm:px-6">
          {/* Exactly 3 unique benefit cards */}
          <div className="flex shrink-0 items-stretch gap-4 pr-4 sm:gap-7 sm:pr-7">
            {BENEFIT_POSTERS.map((poster) => (
              <HorizontalBenefitCard
                key={`primary-${poster.id}`}
                poster={poster}
                tabbable
              />
            ))}
          </div>

          {/* Seamless loop duplicate of those 3 cards */}
          <div
            aria-hidden="true"
            className="flex shrink-0 items-stretch gap-4 pr-4 sm:gap-7 sm:pr-7 motion-reduce:hidden"
          >
            {BENEFIT_POSTERS.map((poster) => (
              <HorizontalBenefitCard
                key={`loop-${poster.id}`}
                poster={poster}
                tabbable={false}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
