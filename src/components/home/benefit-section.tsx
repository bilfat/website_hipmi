"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
} from "lucide-react";
import {
  Benefit3DIcon,
  type BenefitIconVariant,
} from "@/components/home/benefit-3d-icon";

interface BenefitSlide {
  id: string;
  pill: string;
  stamp: string;
  metric: string;
  metricLabel: string;
  title: string;
  description: string;
  highlights: string[];
  iconVariant: BenefitIconVariant;
  ctaLabel: string;
  ctaHref: string;
}

const BENEFITS: BenefitSlide[] = [
  {
    id: "b-01",
    pill: "Mentoring 1-on-1",
    stamp: "ARTHAKARSA · PILAR 01",
    metric: "1-on-1",
    metricLabel: "Pendampingan Praktisi",
    title: "Dibimbing langsung menjadi pengusaha berdaya saing.",
    description:
      "Belajar dari praktisi bisnis dan CEO alumni HIPMI—dari validasi produk siap jual (MVP), strategi harga, hingga arus kas.",
    highlights: ["Kurikulum MVP", "Mentor Beromzet", "Bedah Studi Kasus"],
    iconVariant: "mentoring",
    ctaLabel: "Ikuti Program Mentoring",
    ctaHref: "/daftar",
  },
  {
    id: "b-02",
    pill: "Jejaring Nasional",
    stamp: "ARTHAKARSA · PILAR 02",
    metric: "34",
    metricLabel: "Provinsi Terhubung",
    title: "Akses relasi bisnis & forum investor tanpa batas.",
    description:
      "Gerbang menuju ekosistem wirausaha mahasiswa terbesar dari BPC Kab. Bandung, BPD Jabar, hingga BPP HIPMI se-Indonesia.",
    highlights: ["Business Matching", "Sinergi Supply Chain", "Temu Investor"],
    iconVariant: "network",
    ctaLabel: "Jelajahi Ekosistem",
    ctaHref: "/daftar",
  },
  {
    id: "b-03",
    pill: "Scale Up & Legalitas",
    stamp: "ARTHAKARSA · PILAR 03",
    metric: "360°",
    metricLabel: "Akselerasi Bisnis",
    title: "Kembangkan omzet, etalase digital, dan izin resmi.",
    description:
      "Naikkan skala pasar lewat etalase prioritas HIPMI CENTRAL, panggung expo tahunan, pendampingan NIB/HAKI, dan akses modal.",
    highlights: ["Etalase Prioritas", "NIB & HAKI", "Panggung Expo"],
    iconVariant: "growth",
    ctaLabel: "Akselerasi Bisnismu",
    ctaHref: "/daftar",
  },
];

const AUTO_ADVANCE_MS = 4500;

export const BenefitSection: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const [isOnScreen, setIsOnScreen] = useState(true);
  const [isDesktop, setIsDesktop] = useState(true);
  const sectionRef = useRef<HTMLElement>(null);
  const dragStartXRef = useRef<number | null>(null);

  const total = BENEFITS.length;

  const goTo = useCallback(
    (index: number) => {
      setActiveIndex(((index % total) + total) % total);
    },
    [total]
  );

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Respect prefers-reduced-motion & track desktop breakpoint for 3D spread
  useEffect(() => {
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqDesktop = window.matchMedia("(min-width: 640px)");
    const syncMotion = () => setIsReducedMotion(mqMotion.matches);
    const syncDesktop = () => setIsDesktop(mqDesktop.matches);
    syncMotion();
    syncDesktop();
    mqMotion.addEventListener("change", syncMotion);
    mqDesktop.addEventListener("change", syncDesktop);
    return () => {
      mqMotion.removeEventListener("change", syncMotion);
      mqDesktop.removeEventListener("change", syncDesktop);
    };
  }, []);

  // Pause auto-rotation when section is offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsOnScreen(entry.isIntersecting),
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Auto-rotate timer with full pause guards (hover, focus, hidden tab, offscreen, reduced-motion)
  useEffect(() => {
    if (isHoveredOrFocused || isReducedMotion || !isOnScreen) {
      return;
    }

    let timer: ReturnType<typeof setInterval> | undefined;

    const start = () => {
      if (document.hidden) return;
      timer = setInterval(() => {
        setActiveIndex((prev) => (prev + 1) % total);
      }, AUTO_ADVANCE_MS);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (timer) clearInterval(timer);
        timer = undefined;
      } else {
        if (timer) clearInterval(timer);
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isHoveredOrFocused, isReducedMotion, isOnScreen, total]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore drag start if user clicked an interactive link
    if ((e.target as HTMLElement).closest("a, button")) return;
    dragStartXRef.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const deltaX = e.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (deltaX < -45) {
      goNext();
    } else if (deltaX > 45) {
      goPrev();
    }
  };

  const handlePointerCancel = () => {
    dragStartXRef.current = null;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  // Map cyclic offset: 0 = center, 1 = right, -1 = left
  const getRelativeOffset = (idx: number) => {
    const diff = (idx - activeIndex + total) % total;
    if (diff === 0) return 0;
    if (diff === 1) return 1;
    return -1;
  };

  const activeSlide = BENEFITS[activeIndex];

  return (
    <section
      ref={sectionRef}
      aria-labelledby="benefit-section-heading"
      className="relative w-full py-10 sm:py-20 lg:py-24 bg-[#19060B] text-[#FDF7F2] overflow-hidden border-b border-[#E8B577]/15"
    >
      {/* Subtle dark-wine editorial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_45%,rgba(90,23,34,0.55),transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[360px] rounded-full bg-[#E8B577]/10 blur-3xl"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-6 sm:space-y-12">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 border-b border-[#FDF7F2]/10 pb-4 sm:pb-6">
          <div className="space-y-2 sm:space-y-2.5 max-w-xl">
            <h2
              id="benefit-section-heading"
              className="font-serif text-2xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-[#FDF7F2] tracking-[-0.025em] leading-[1.15]"
            >
              3 Keuntungan Utama{" "}
              <br className="sm:hidden" />
              <span className="text-[#E8B577] italic font-bold">
                Bergabung di HIPMI
              </span>
            </h2>
            <p className="font-ui text-xs sm:text-sm text-[#E7DDD5]/80 leading-relaxed max-w-[54ch]">
              Inkubator dan akselerator terpadu untuk fondasi bisnis, jejaring
              nasional, dan pendampingan legalitas kader.
            </p>
          </div>

          <Link
            href="/daftar"
            className="min-h-[44px] w-fit inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#E8B577] hover:bg-[#f0c793] text-[#19060B] text-xs sm:text-sm font-semibold shadow-lg transition-colors shrink-0 self-start md:self-end focus-visible:ring-2 focus-visible:ring-[#FDF7F2] focus-visible:outline-none"
          >
            <span>Daftar Menjadi Kader</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
        </div>

        {/* 3D Perspective Coverflow Stage */}
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="Keuntungan bergabung dengan HIPMI"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPointerEnter={() => setIsHoveredOrFocused(true)}
          onPointerLeave={() => setIsHoveredOrFocused(false)}
          onFocusCapture={() => setIsHoveredOrFocused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsHoveredOrFocused(false);
            }
          }}
          className="relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8B577]/70 rounded-3xl"
        >
          {/* Screen reader live announcement */}
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            Slide {activeIndex + 1} dari {total}: {activeSlide.pill} —{" "}
            {activeSlide.title}
          </div>

          {/* 3D Stage Viewport (swipe / drag enabled) */}
          <div
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            className="relative min-h-[380px] sm:min-h-[450px] py-2 sm:py-4 flex items-center justify-center touch-pan-y select-none cursor-grab active:cursor-grabbing"
            style={{ perspective: "1400px" }}
          >
            {BENEFITS.map((item, idx) => {
              const offset = getRelativeOffset(idx);
              const isCenter = offset === 0;
              const spreadX = isDesktop ? "56%" : "22%";

              return (
                <motion.article
                  key={item.id}
                  initial={false}
                  animate={{
                    x: isCenter ? "0%" : offset === 1 ? spreadX : `-${spreadX}`,
                    scale: isCenter ? 1 : isDesktop ? 0.84 : 0.86,
                    rotateY: isReducedMotion
                      ? 0
                      : isCenter
                      ? 0
                      : offset === 1
                      ? -14
                      : 14,
                    opacity: isCenter ? 1 : 0.36,
                    zIndex: isCenter ? 30 : 10,
                  }}
                  transition={
                    isReducedMotion
                      ? { duration: 0 }
                      : {
                          type: "spring",
                          stiffness: 240,
                          damping: 28,
                          mass: 0.9,
                        }
                  }
                  onClick={() => {
                    if (!isCenter) goTo(idx);
                  }}
                  aria-hidden={!isCenter}
                  style={{
                    filter: isCenter ? "blur(0px)" : "blur(2px)",
                  }}
                  className={`absolute w-full max-w-[300px] sm:max-w-[560px] rounded-2xl p-4 sm:p-8 flex flex-col justify-between transition-colors ${
                    isCenter
                      ? "bg-[#FDF7F2] text-[#171313] shadow-[0_28px_70px_rgba(0,0,0,0.55)] cursor-default"
                      : "bg-[#2C0E16] text-[#FDF7F2]/60 shadow-[0_16px_40px_rgba(0,0,0,0.4)] cursor-pointer hover:opacity-60 flex"
                  }`}
                >
                  {/* Card Top Bar: Pill + Editorial Stamp */}
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 sm:px-3.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold tracking-wide ${
                        isCenter
                          ? "bg-[#3D0F16] text-[#FDF7F2]"
                          : "bg-[#FDF7F2]/10 text-[#FDF7F2]/70"
                      }`}
                    >
                      {item.pill}
                    </span>

                    <div
                      className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full border flex items-center justify-center text-center leading-[1.05] text-[7px] sm:text-[8px] font-bold uppercase tracking-wider p-1 sm:p-1.5 select-none ${
                        isCenter
                          ? "border-[#5A1722]/30 text-[#5A1722]"
                          : "border-[#FDF7F2]/15 text-[#FDF7F2]/40"
                      }`}
                    >
                      {item.stamp}
                    </div>
                  </div>

                  {/* Hero Row: Oversized Editorial Metric + Interactive Three.js 3D Icon */}
                  <div className="my-2.5 sm:my-5 flex items-center justify-between gap-3 sm:gap-4">
                    <div className="space-y-0.5 sm:space-y-1">
                      <div
                        className={`font-serif font-black tracking-[-0.03em] leading-none tabular-nums text-4xl sm:text-7xl ${
                          isCenter ? "text-[#5A1722]" : "text-[#E8B577]/50"
                        }`}
                      >
                        {item.metric}
                      </div>
                      <p
                        className={`text-[10px] sm:text-xs font-semibold uppercase tracking-wider ${
                          isCenter ? "text-[#6B6260]" : "text-[#FDF7F2]/50"
                        }`}
                      >
                        {item.metricLabel}
                      </p>
                    </div>

                    {/* Live Three.js 3D Icon rendered only on the active center card */}
                    <div className="w-24 h-24 sm:w-40 sm:h-40 shrink-0 flex items-center justify-center rounded-full bg-[radial-gradient(circle,rgba(232,181,119,0.22)_0%,transparent_72%)]">
                      {isCenter ? (
                        <Benefit3DIcon
                          variant={item.iconVariant}
                          className="w-full h-full cursor-grab active:cursor-grabbing"
                        />
                      ) : null}
                    </div>
                  </div>

                  {/* Editorial Copy & Facilities */}
                  <div className="space-y-3 sm:space-y-4">
                    <div className="space-y-1 sm:space-y-1.5">
                      <h3
                        className={`font-serif font-bold text-lg sm:text-2xl leading-snug tracking-[-0.015em] ${
                          isCenter ? "text-[#171313]" : "text-[#FDF7F2]/80"
                        }`}
                      >
                        {item.title}
                      </h3>
                      <p
                        className={`font-ui text-xs sm:text-sm leading-relaxed ${
                          isCenter ? "text-[#524644]" : "text-[#FDF7F2]/55"
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>

                    {/* Compact Facility Chips + Action Link */}
                    <div className="pt-3 sm:pt-4 border-t border-[#5A1722]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                      <div className="flex flex-wrap gap-1 sm:gap-1.5">
                        {item.highlights.map((h) => (
                          <span
                            key={h}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-medium ${
                              isCenter
                                ? "bg-[#F2E5E8] text-[#3D0F16]"
                                : "bg-[#FDF7F2]/10 text-[#FDF7F2]/60"
                            }`}
                          >
                            <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#5A1722]" />
                            {h}
                          </span>
                        ))}
                      </div>

                      {isCenter && (
                        <Link
                          href={item.ctaHref}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A1722] hover:text-[#3D0F16] underline underline-offset-4 shrink-0 min-h-[36px] focus-visible:ring-2 focus-visible:ring-[#5A1722] focus-visible:outline-none rounded"
                        >
                          <span>{item.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* Minimal non-intrusive slide indicator */}
          <div
            aria-hidden="true"
            className="mt-3 flex items-center justify-center gap-1.5"
          >
            {BENEFITS.map((item, idx) => (
              <span
                key={item.id}
                className={`h-1 rounded-full transition-all duration-300 ${
                  idx === activeIndex
                    ? "w-7 bg-[#E8B577]"
                    : "w-1.5 bg-[#FDF7F2]/25"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
