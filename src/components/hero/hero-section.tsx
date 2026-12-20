"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { HeroSilhouette } from "./hero-silhouette";
import { HeroFloatingLogos } from "./hero-floating-logos";
import { HeroIdentityCards } from "./hero-identity-cards";
import { HeroIntro } from "./hero-intro";
import { HeroMessage } from "./hero-message";
import { HeroSliderControls } from "./hero-slider-controls";
import { HeroBottomBar } from "./hero-bottom-bar";
import { HERO_SLIDES, HeroSlideData, LeadershipProfile } from "./hero-config";
import { DecorativeLines } from "@/components/ui/decorative-lines";

export const HeroSection: React.FC = () => {
  const { data } = useAppData();
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isReducedMotion, setIsReducedMotion] = useState(false);

  // Check prefers-reduced-motion media query per Section 13
  useEffect(() => {
    if (typeof window !== "undefined") {
      const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      setIsReducedMotion(mediaQuery.matches);
      const listener = (e: MediaQueryListEvent) => setIsReducedMotion(e.matches);
      mediaQuery.addEventListener("change", listener);
      return () => mediaQuery.removeEventListener("change", listener);
    }
  }, []);

  const slide: HeroSlideData = useMemo(() => {
    const base = HERO_SLIDES[currentSlideIndex] || HERO_SLIDES[0];
    const heroSetting = data.cmsSettings?.homepage_hero as Record<string, string> | undefined;
    const activeCabId = data.activeCabinetId;
    const activeLeaders = data.leadershipProfiles.filter(
      (p) => !activeCabId || p.cabinet_id === activeCabId
    );
    const ketum = activeLeaders.find((p) => p.leader_role === "ketum");
    const waketum = activeLeaders.find((p) => p.leader_role === "waketum");
    const sekjenAssignment = data.cabinetAssignments.find(
      (a) =>
        a.base_role === "sekjen" &&
        (!activeCabId || a.cabinet_id === activeCabId) &&
        (!("status" in a) || a.status === "active"),
    );
    const sekjenUser =
      sekjenAssignment && "user_id" in sekjenAssignment && sekjenAssignment.user_id
        ? data.users.find((u) => u.id === sekjenAssignment.user_id)
        : undefined;
    const sekjenName =
      sekjenUser?.name ||
      (sekjenAssignment && "display_name" in sekjenAssignment
        ? sekjenAssignment.display_name
        : "") ||
      "";
    const sekjenPhoto =
      sekjenUser?.avatar_url ||
      (sekjenAssignment && "avatar_url" in sekjenAssignment
        ? sekjenAssignment.avatar_url
        : "") ||
      "/assets/siluet.png";
    const sekjenStudyProgram =
      sekjenUser?.study_program ||
      (sekjenAssignment && "study_program_name" in sekjenAssignment
        ? sekjenAssignment.study_program_name
        : "") ||
      sekjenUser?.faculty_name ||
      (sekjenAssignment && "faculty_name" in sekjenAssignment
        ? sekjenAssignment.faculty_name
        : "") ||
      "";

    const sekjen: LeadershipProfile | null =
      sekjenAssignment && sekjenName
        ? {
            name: sekjenName,
            role: "SEKRETARIS JENDERAL",
            photo: sekjenPhoto,
            bio: sekjenStudyProgram,
          }
        : null;

    const leaders: HeroSlideData["leaders"] = [
      ketum
        ? {
            name: ketum.display_name,
            role: ketum.tag || ketum.role_title,
            photo: ketum.photo_url || base.leaders[0].photo,
            bio: ketum.study_program_name || base.leaders[0].bio,
          }
        : base.leaders[0],
      waketum
        ? {
            name: waketum.display_name,
            role: waketum.tag || waketum.role_title,
            photo: waketum.photo_url || base.leaders[1].photo,
            bio: waketum.study_program_name || base.leaders[1].bio,
          }
        : base.leaders[1],
    ];

    return {
      ...base,
      introBadge: heroSetting?.hero_badge || base.introBadge,
      introTitle: heroSetting?.hero_headline || base.introTitle,
      introDescription: heroSetting?.hero_subheadline || base.introDescription,
      ctaText: heroSetting?.cta_primary_label || base.ctaText,
      ctaHref: heroSetting?.cta_primary_link || base.ctaHref,
      leaders,
      sekjen,
    };
  }, [
    currentSlideIndex,
    data.cmsSettings,
    data.leadershipProfiles,
    data.cabinetAssignments,
    data.activeCabinetId,
    data.users,
  ]);
  const editorialEase = [0.22, 0.8, 0.3, 1] as const;

  const handlePrev = () => {
    setCurrentSlideIndex((prev) =>
      prev === 0 ? HERO_SLIDES.length - 1 : prev - 1
    );
  };

  const handleNext = () => {
    setCurrentSlideIndex((prev) =>
      prev === HERO_SLIDES.length - 1 ? 0 : prev + 1
    );
  };

  const handleSelect = (index: number) => {
    setCurrentSlideIndex(index);
  };

  return (
    <section
      className="relative w-full min-h-[100dvh] lg:h-[100dvh] lg:min-h-[620px] lg:max-h-[860px] xl:max-h-[900px] bg-gradient-to-b from-[#FFFFFF] via-[#FCF8F6] to-[#F8EFF1] overflow-hidden flex flex-col justify-between pt-[64px] sm:pt-[76px] lg:pt-14 pb-0 select-none"
      aria-label="Hero ARTHAKARSA Editorial"
    >
      {/* LAYER 1: Background Atmosphere Glows (desktop/tablet only for mobile GPU smoothness) */}
      <div className="hidden sm:block absolute inset-0 pointer-events-none z-0 overflow-hidden">
        {/* Central warm glow */}
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[720px] sm:w-[980px] h-[450px] bg-gradient-to-b from-brand-burgundy/10 via-[#E8B577]/12 to-transparent rounded-full blur-3xl" />
        {/* Left mauve accent */}
        <div className="absolute top-1/3 -left-36 w-[450px] h-[450px] bg-[#A07A8E]/10 rounded-full blur-3xl" />
        {/* Right pale blush accent */}
        <div className="absolute top-1/4 -right-36 w-[480px] h-[480px] bg-brand-burgundy/8 rounded-full blur-3xl" />
      </div>

      {/* LAYER 2: Organic Thin Contour Lines */}
      <div className="absolute inset-0 pointer-events-none z-1">
        <DecorativeLines
          variant="contour"
          className="inset-0 w-full h-full opacity-45"
        />
        <DecorativeLines
          variant="ribbon"
          className="bottom-14 w-full h-48 opacity-35"
        />
      </div>

      {/* LAYER 3: Giant Backdrop Typography "ARTHAKARSA"
          On mobile sits softly behind the "MENCETAK WIRAUSAHA" tagline; on desktop spans upper backdrop */}
      <div
        className="absolute inset-0 flex items-start lg:items-center justify-center pointer-events-none z-10 overflow-hidden pt-[258px] sm:pt-[285px] md:pt-[275px] lg:pt-0 lg:-translate-y-32 xl:-translate-y-36"
        aria-hidden="true"
      >
        <motion.div
          key={`backdrop-${slide.id}`}
          className="w-full max-w-[1440px] mx-auto text-center px-3 sm:px-6 lg:px-8"
          initial={isReducedMotion ? undefined : { x: 80, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{
            duration: 0.9,
            delay: 0,
            ease: editorialEase,
          }}
        >
          <span
            className="block font-ui font-black whitespace-nowrap text-[10.8vw] sm:text-[10.8vw] md:text-[10.6vw] lg:text-[min(10.4vw,152px)] xl:text-[min(10.2vw,176px)] 2xl:text-[min(10vw,196px)] leading-none tracking-[0.02em] sm:tracking-[0.04em] lg:tracking-[0.05em] uppercase select-none"
            style={{
              background:
                "linear-gradient(180deg, rgba(90, 23, 34, 0.28) 0%, rgba(221, 165, 173, 0.18) 65%, rgba(90, 23, 34, 0.04) 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            {slide.backdropWord}
          </span>
        </motion.div>
      </div>

      {/* LAYER 4: Floating Official ARTHAKARSA Logos */}
      <HeroFloatingLogos isReducedMotion={isReducedMotion} />

      {/* LAYER 5: Responsive Content Frame
          Mobile (< lg): Text Intro & Tagline FIRST at top -> Leader Photos & Identity Cards BELOW anchored to Bottom Bar
          Desktop (lg+): 3-Column Editorial Stage (Intro Left | Leaders Center | Message Right) */}
      <div className="relative z-30 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 flex-1 flex flex-col justify-between lg:justify-end">
        <AnimatePresence mode="wait">
          <motion.div
            key={slide.id}
            initial={isReducedMotion ? undefined : { opacity: 0.9 }}
            animate={{ opacity: 1 }}
            exit={isReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.97, ease: editorialEase }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 sm:gap-4 lg:gap-6 items-end w-full flex-1 lg:flex-initial pt-1 sm:pt-3 lg:pt-0"
          >
            {/* 1. Left Column (Mobile TOP - Order 1): HIPMI Introduction */}
            <div className="lg:col-span-3 order-1 lg:order-1 flex justify-center lg:justify-start lg:self-center pb-0.5 lg:pb-8">
              <HeroIntro
                badge={slide.introBadge}
                title={slide.introTitle}
                description={slide.introDescription}
                ctaText={slide.ctaText}
                ctaHref={slide.ctaHref}
                isReducedMotion={isReducedMotion}
              />
            </div>

            {/* 2. Right Column (Mobile SECOND above photos - Order 2, Desktop Right - Order 3): Editorial Tagline */}
            <div className="lg:col-span-3 order-2 lg:order-3 flex justify-center lg:justify-end lg:self-center pb-0.5 lg:pb-8">
              <HeroMessage
                lines={slide.messageLines}
                isReducedMotion={isReducedMotion}
              />
            </div>

            {/* 3. Center Column (Mobile BOTTOM - Order 3, Desktop Center - Order 2): Dual Leader Portraits & Identity Cards */}
            <div className="lg:col-span-6 order-3 lg:order-2 flex flex-col items-center justify-end relative self-end w-full mt-auto pt-1 lg:pt-0">
              <HeroSilhouette
                leaders={slide.leaders}
                sekjen={slide.sekjen}
                isReducedMotion={isReducedMotion}
              />
              <HeroIdentityCards
                leaders={slide.leaders}
                sekjen={slide.sekjen}
                isReducedMotion={isReducedMotion}
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* LAYER 5.5: Executive Metrics Bottom Bar (Pinned to Very Bottom Edge of Laptop Screen) */}
      <HeroBottomBar isReducedMotion={isReducedMotion} />

      {/* LAYER 6: Bottom Multi-Layer Organic Wave SVG (Subtle behind bottom bar) */}
      <div
        className="absolute bottom-0 left-0 right-0 w-full pointer-events-none z-0 overflow-hidden leading-none opacity-40"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 1440 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
          className="w-full h-10 sm:h-14 lg:h-16"
        >
          {/* Layer 3: Dusty Rose transition wave */}
          <path
            d="M0,70 C320,130 520,30 840,90 C1160,150 1340,60 1440,75 L1440,180 L0,180 Z"
            fill="#F2E5E8"
            fillOpacity="0.75"
          />
          {/* Layer 4: Champagne Gold accent wave line */}
          <path
            d="M0,85 C280,145 560,50 880,105 C1200,160 1360,70 1440,90"
            stroke="#E8B577"
            strokeWidth="2"
            strokeOpacity="0.85"
            fill="none"
          />
          {/* Layer 2: Dark Wine deep foundation wave */}
          <path
            d="M0,105 C360,165 600,75 920,125 C1240,175 1380,95 1440,110 L1440,180 L0,180 Z"
            fill="#3D0F16"
            fillOpacity="0.14"
          />
          {/* Layer 1: Primary Burgundy organic crest */}
          <path
            d="M0,135 C300,175 580,115 900,150 C1220,185 1380,135 1440,145 L1440,180 L0,180 Z"
            fill="#5A1722"
            fillOpacity="0.10"
          />
        </svg>
      </div>

      {/* LAYER 7: Slider Controls (Previous / Next / Dots)
          Only displayed if multiple slides exist */}
      {HERO_SLIDES.length > 1 && (
        <div className="relative z-50 w-full pb-2">
          <HeroSliderControls
            totalSlides={HERO_SLIDES.length}
            activeSlide={currentSlideIndex}
            onPrev={handlePrev}
            onNext={handleNext}
            onSelect={handleSelect}
          />
        </div>
      )}
    </section>
  );
};
