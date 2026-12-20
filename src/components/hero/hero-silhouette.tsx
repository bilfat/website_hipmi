"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { LeadershipProfile } from "./hero-config";

interface HeroSilhouetteProps {
  leaders: [LeadershipProfile, LeadershipProfile];
  sekjen?: LeadershipProfile | null;
  className?: string;
  isReducedMotion?: boolean;
}

export const HeroSilhouette: React.FC<HeroSilhouetteProps> = ({
  leaders,
  sekjen = null,
  className = "",
  isReducedMotion = false,
}) => {
  const [ketum, waketum] = leaders;
  const editorialEase = [0.22, 0.8, 0.3, 1] as const;

  const ketumPhoto = ketum.photo || "/assets/eca.png";
  const waketumPhoto = waketum.photo || "/assets/riksa.png";
  const hasSekjen = Boolean(sekjen);

  if (!hasSekjen) {
    return (
      <div
        className={`relative flex items-end justify-center pointer-events-none select-none ${className}`}
        aria-label="Foto Pimpinan Kabinet ARTHAKARSA"
      >
        <motion.div
          className="relative flex items-end justify-center -space-x-10 xs:-space-x-12 sm:-space-x-16 md:-space-x-20 lg:-space-x-24 xl:-space-x-28 w-full max-w-[920px]"
          initial={isReducedMotion ? undefined : { x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{
            duration: 0.9,
            delay: 0,
            ease: editorialEase,
          }}
        >
          {/* Figure 1 (Left - Ketua Umum) */}
          <div
            className="relative z-20 w-[min(51vw,32dvh)] sm:w-[275px] md:w-[335px] lg:w-[375px] xl:w-[420px] 2xl:w-[455px] aspect-square flex-shrink-0 overflow-hidden"
            style={{
              filter: "drop-shadow(0 16px 26px rgba(61, 15, 22, 0.24))",
            }}
          >
            <Image
              src={ketumPhoto}
              alt={`${ketum.name} - ${ketum.role}`}
              fill
              priority
              sizes="(max-width: 640px) 240px, (max-width: 1024px) 335px, 455px"
              className="object-cover object-top scale-[1.12] origin-top"
            />
          </div>

          {/* Figure 2 (Right - Wakil Ketua Umum) */}
          <div
            className="relative z-10 w-[min(48vw,30.5dvh)] sm:w-[260px] md:w-[318px] lg:w-[355px] xl:w-[395px] 2xl:w-[430px] aspect-square flex-shrink-0 overflow-hidden"
            style={{
              filter: "drop-shadow(0 14px 22px rgba(61, 15, 22, 0.20))",
            }}
          >
            <Image
              src={waketumPhoto}
              alt={`${waketum.name} - ${waketum.role}`}
              fill
              priority
              sizes="(max-width: 640px) 225px, (max-width: 1024px) 318px, 430px"
              className="object-contain object-bottom"
            />
          </div>
        </motion.div>
      </div>
    );
  }

  const sekjenPhoto = sekjen?.photo || "/assets/siluet.png";

  return (
    <div
      className={`relative flex items-end justify-center pointer-events-none select-none w-full ${className}`}
      aria-label="Foto Pimpinan Kabinet ARTHAKARSA"
    >
      {/* Trio Layout:
          - Mobile (< lg): 2 figures in back row (Sekjen left, Waketum right), Ketum centered in foreground (z-20)
          - Desktop (lg+): Horizontal row ordered Sekjen -> Ketum -> Waketum */}
      <motion.div
        className="relative flex items-end justify-center gap-3 sm:gap-7 lg:gap-0 lg:-space-x-16 xl:-space-x-20 2xl:-space-x-24 w-full max-w-[960px] pt-3 sm:pt-4 lg:pt-0"
        initial={isReducedMotion ? undefined : { x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{
          duration: 0.9,
          delay: 0,
          ease: editorialEase,
        }}
      >
        {/* 1. Sekretaris Jenderal (Desktop Left, Mobile Back-Left) */}
        <div
          className="relative z-10 lg:order-1 max-lg:-translate-y-4 sm:max-lg:-translate-y-6 w-[min(45vw,27dvh)] sm:w-[235px] md:w-[265px] lg:w-[275px] xl:w-[310px] 2xl:w-[345px] aspect-square flex-shrink-0 overflow-hidden"
          style={{
            filter: "drop-shadow(0 14px 22px rgba(61, 15, 22, 0.20))",
          }}
        >
          <Image
            src={sekjenPhoto}
            alt={`${sekjen?.name ?? "Sekretaris Jenderal"} - ${sekjen?.role ?? "SEKRETARIS JENDERAL"}`}
            fill
            priority
            unoptimized
            sizes="(max-width: 640px) 200px, (max-width: 1024px) 265px, 345px"
            className="object-contain object-bottom"
          />
        </div>

        {/* 2. Ketua Umum (Desktop Center, Mobile Front-Center in front of Sekjen & Waketum) */}
        <div
          className="max-lg:absolute max-lg:bottom-0 max-lg:left-1/2 max-lg:-translate-x-1/2 lg:relative z-20 lg:order-2 w-[min(50vw,31dvh)] sm:w-[265px] md:w-[300px] lg:w-[315px] xl:w-[355px] 2xl:w-[390px] aspect-square flex-shrink-0 overflow-hidden"
          style={{
            filter: "drop-shadow(0 16px 26px rgba(61, 15, 22, 0.26))",
          }}
        >
          <Image
            src={ketumPhoto}
            alt={`${ketum.name} - ${ketum.role}`}
            fill
            priority
            sizes="(max-width: 640px) 235px, (max-width: 1024px) 300px, 390px"
            className="object-cover object-top scale-[1.12] origin-top"
          />
        </div>

        {/* 3. Wakil Ketua Umum (Desktop Right, Mobile Back-Right) */}
        <div
          className="relative z-10 lg:order-3 max-lg:-translate-y-4 sm:max-lg:-translate-y-6 w-[min(45vw,27dvh)] sm:w-[235px] md:w-[265px] lg:w-[275px] xl:w-[310px] 2xl:w-[345px] aspect-square flex-shrink-0 overflow-hidden"
          style={{
            filter: "drop-shadow(0 14px 22px rgba(61, 15, 22, 0.20))",
          }}
        >
          <Image
            src={waketumPhoto}
            alt={`${waketum.name} - ${waketum.role}`}
            fill
            priority
            sizes="(max-width: 640px) 200px, (max-width: 1024px) 265px, 345px"
            className="object-contain object-bottom"
          />
        </div>
      </motion.div>
    </div>
  );
};
