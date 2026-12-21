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
  const isInView = useInView(metricsRef, { once: true, amount: "some" });
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setHasMounted(true), 80);
    return () => clearTimeout(id);
  }, []);

  const shouldStartCount = isInView || hasMounted;

  return (
    <motion.div
      initial={isReducedMotion ? undefined : { opacity: 0.92, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 0.8, 0.3, 1] }}
      className="relative z-30 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-12 mt-auto pt-2.5 sm:pt-3 pb-3 sm:pb-4 border-t border-brand-antique-gold/40 bg-surface-white/95 lg:bg-transparent pointer-events-auto"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-4 lg:gap-6">

        {/* Left Side: Motto / Tagline with gold dot and link */}
        <div className="space-y-0.5 sm:space-y-1 max-w-xl text-center lg:text-left mx-auto lg:mx-0">
          <div className="flex items-center justify-center lg:justify-start gap-1.5 sm:gap-2">
            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-brand-antique-gold shrink-0" aria-hidden="true" />
            <p className="font-ui text-[11px] sm:text-sm xl:text-base text-wine-950 font-medium leading-snug text-pretty">
              Menjunjung etika, mengutamakan inovasi, dan berani melampaui batas.
            </p>
          </div>
          <Link
            href="/tentang-kami"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center lg:justify-start gap-1.5 text-xs lg:text-sm font-semibold text-brand-burgundy hover:text-brand-dark-wine lg:pl-4 px-2 sm:px-0 py-1.5 sm:py-1 transition-colors group"
          >
            <span>Pelajari selengkapnya</span>
            <ArrowRight className="w-3.5 h-3.5 text-brand-antique-gold group-hover:translate-x-1 transition-transform" aria-hidden="true" />
          </Link>
        </div>

        {/* Right Side: 4 Executive Metrics (2x2 on mobile for readability, 4 columns on sm+) */}
        <div
          ref={metricsRef}
          className="grid grid-cols-2 sm:grid-cols-4 lg:flex items-center justify-between lg:justify-end gap-y-2.5 sm:gap-y-0 sm:divide-x divide-brand-antique-gold/35 w-full lg:w-auto bg-surface-white sm:bg-transparent rounded-xl sm:rounded-none py-2.5 sm:py-0 px-2 sm:px-0 border border-brand-antique-gold/30 sm:border-0"
        >
          {/* 1. Tahun Berdiri */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-2 sm:px-4 lg:pr-5 lg:pl-0 min-w-0">
            <span className="font-display font-black tabular-nums text-lg sm:text-2xl xl:text-3xl text-wine-950 leading-none">
              <CountUpNumber
                target={2006}
                durationMs={1400}
                isReducedMotion={isReducedMotion}
                start={shouldStartCount}
              />
            </span>
            <span className="font-ui text-[11px] xl:text-xs tracking-wide text-neutral-dark uppercase font-bold mt-1 leading-tight whitespace-nowrap">
              THN BERDIRI
            </span>
          </div>

          {/* 2. 4 Bidang */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-2 sm:px-4 lg:px-5 min-w-0 border-l border-brand-antique-gold/35 sm:border-l-0">
            <span className="font-display font-black tabular-nums text-lg sm:text-2xl xl:text-3xl text-wine-950 leading-none">
              <CountUpNumber
                target={4}
                durationMs={900}
                isReducedMotion={isReducedMotion}
                start={shouldStartCount}
              />
            </span>
            <span className="font-ui text-[11px] xl:text-xs tracking-wide text-neutral-dark uppercase font-bold mt-1 leading-tight whitespace-nowrap">
              BIDANG KERJA
            </span>
          </div>

          {/* 3. 10 Kompartemen */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-2 sm:px-4 lg:px-5 min-w-0">
            <span className="font-display font-black tabular-nums text-lg sm:text-2xl xl:text-3xl text-wine-950 leading-none">
              <CountUpNumber
                target={10}
                durationMs={1000}
                isReducedMotion={isReducedMotion}
                start={shouldStartCount}
              />
            </span>
            <span className="font-ui text-[11px] xl:text-xs tracking-wide text-neutral-dark uppercase font-bold mt-1 leading-tight whitespace-nowrap">
              KOMPARTEMEN
            </span>
          </div>

          {/* 4. Kader Aktif */}
          <div className="flex flex-col items-center lg:items-end text-center lg:text-right px-2 sm:px-4 lg:pl-5 lg:pr-0 min-w-0 border-l border-brand-antique-gold/35 sm:border-l-0">
            <div className="flex items-center gap-0.5 text-wine-950 leading-none">
              <span className="font-display font-black tabular-nums text-lg sm:text-2xl xl:text-3xl">
                <CountUpNumber
                  target={1000}
                  durationMs={1300}
                  isReducedMotion={isReducedMotion}
                  start={shouldStartCount}
                />
              </span>
              <span className="text-gold-600 font-bold text-sm sm:text-base lg:text-lg">+</span>
            </div>
            <span className="font-ui text-[11px] xl:text-xs tracking-wide text-neutral-dark uppercase font-bold mt-1 leading-tight whitespace-nowrap">
              KADER AKTIF
            </span>
          </div>
        </div>

      </div>
    </motion.div>
  );
};
