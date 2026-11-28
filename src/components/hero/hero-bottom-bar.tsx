"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion, useInView } from "framer-motion";

interface HeroBottomBarProps {
  isReducedMotion?: boolean;
}

interface CountUpNumberProps {
  target: number;
  durationMs?: number;
  isReducedMotion?: boolean;
  start: boolean;
}

function CountUpNumber({
  target,
  durationMs = 1400,
  isReducedMotion = false,
  start,
}: CountUpNumberProps) {
  const [value, setValue] = useState(isReducedMotion ? target : 0);

  useEffect(() => {
    if (isReducedMotion) {
      setValue(target);
      return;
    }
    if (!start) return;

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      // Ease-out cubic so numbers start briskly and settle smoothly
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setValue(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, isReducedMotion, start]);

  return <>{value}</>;
}

export const HeroBottomBar: React.FC<HeroBottomBarProps> = ({
  isReducedMotion = false,
}) => {
  const metricsRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(metricsRef, { once: true, amount: 0.25 });

  return (
    <motion.div
      initial={isReducedMotion ? undefined : { opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.3, ease: [0.22, 0.8, 0.3, 1] }}
      className="relative z-30 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-12 mt-auto pt-3.5 pb-4 sm:pb-4 border-t border-[#E8B577]/40 bg-white/60 lg:bg-transparent pointer-events-auto"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-6">

        {/* Left Side: Motto / Tagline with gold dot and link */}
        <div className="space-y-1 max-w-xl text-center lg:text-left mx-auto lg:mx-0">
          <div className="flex items-center justify-center lg:justify-start gap-2">
            <span className="w-2 h-2 rounded-full bg-[#E8B577] shrink-0" aria-hidden="true" />
            <p className="font-ui text-xs sm:text-sm xl:text-base text-wine-950 font-medium leading-snug text-pretty">
              Menjunjung etika, mengutamakan inovasi, dan berani melampaui batas.
            </p>
          </div>
          <Link
            href="/tentang-kami"
            className="inline-flex items-center justify-center lg:justify-start gap-1.5 text-xs lg:text-sm font-semibold text-brand-burgundy hover:text-brand-darkWine lg:pl-4 py-1 transition-colors group"
          >
            <span>Pelajari selengkapnya</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#E8B577] group-hover:translate-x-1 transition-transform" aria-hidden="true" />
          </Link>
        </div>

        {/* Right Side: 4 Executive Metrics in 1 Single Horizontal Row (Mobile -> Desktop) with Count-Up */}
        <div
          ref={metricsRef}
          className="grid grid-cols-4 lg:flex items-center justify-between lg:justify-end divide-x divide-[#E8B577]/35 w-full lg:w-auto"
        >
          {/* 1. Tahun Berdiri */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-1 sm:px-4 lg:pr-5 lg:pl-0 min-w-0">
            <span className="font-serif font-black tabular-nums text-base xs:text-lg sm:text-2xl xl:text-3xl text-wine-950 leading-none">
              <CountUpNumber
                target={2006}
                durationMs={1500}
                isReducedMotion={isReducedMotion}
                start={isInView}
              />
            </span>
            <span className="font-mono text-[8.5px] xs:text-[9.5px] sm:text-[11px] xl:text-xs tracking-normal sm:tracking-wider text-neutral-dark uppercase font-bold mt-1 leading-tight">
              TAHUN BERDIRI
            </span>
          </div>

          {/* 2. 4 Bidang */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-1 sm:px-4 lg:px-5 min-w-0">
            <span className="font-serif font-black tabular-nums text-base xs:text-lg sm:text-2xl xl:text-3xl text-wine-950 leading-none">
              <CountUpNumber
                target={4}
                durationMs={900}
                isReducedMotion={isReducedMotion}
                start={isInView}
              />
            </span>
            <span className="font-mono text-[8.5px] xs:text-[9.5px] sm:text-[11px] xl:text-xs tracking-normal sm:tracking-wider text-neutral-dark uppercase font-bold mt-1 leading-tight">
              BIDANG KERJA
            </span>
          </div>

          {/* 3. 8 Kompartemen */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-1 sm:px-4 lg:px-5 min-w-0">
            <span className="font-serif font-black tabular-nums text-base xs:text-lg sm:text-2xl xl:text-3xl text-wine-950 leading-none">
              <CountUpNumber
                target={8}
                durationMs={1000}
                isReducedMotion={isReducedMotion}
                start={isInView}
              />
            </span>
            <span className="font-mono text-[8.5px] xs:text-[9.5px] sm:text-[11px] xl:text-xs tracking-normal sm:tracking-wider text-neutral-dark uppercase font-bold mt-1 leading-tight">
              KOMPARTEMEN
            </span>
          </div>

          {/* 4. Kader Aktif */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-1 sm:px-4 lg:pl-5 lg:pr-0 min-w-0">
            <div className="flex items-center gap-0.5 text-wine-950 leading-none">
              <span className="font-serif font-black tabular-nums text-base xs:text-lg sm:text-2xl xl:text-3xl">
                <CountUpNumber
                  target={100}
                  durationMs={1300}
                  isReducedMotion={isReducedMotion}
                  start={isInView}
                />
              </span>
              <span className="text-gold-600 font-bold text-xs sm:text-base lg:text-lg">+</span>
            </div>
            <span className="font-mono text-[8.5px] xs:text-[9.5px] sm:text-[11px] xl:text-xs tracking-normal sm:tracking-wider text-neutral-dark uppercase font-bold mt-1 leading-tight">
              KADER AKTIF
            </span>
          </div>
        </div>

      </div>
    </motion.div>
  );
};
