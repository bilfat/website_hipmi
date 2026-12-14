"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { LeadershipProfile } from "./hero-config";

interface HeroSilhouetteProps {
  leaders: [LeadershipProfile, LeadershipProfile];
  className?: string;
  isReducedMotion?: boolean;
}

export const HeroSilhouette: React.FC<HeroSilhouetteProps> = ({
  leaders,
  className = "",
  isReducedMotion = false,
}) => {
  const [ketum, ketua] = leaders;
  const editorialEase = [0.22, 0.8, 0.3, 1] as const;

  const ketumPhoto = ketum.photo || "/assets/eca.png";
  const ketuaPhoto = ketua.photo || "/assets/riksa.png";

  return (
    <div
      className={`relative flex items-end justify-center pointer-events-none select-none ${className}`}
      aria-label="Foto Pimpinan Kabinet ARTHAKARSA"
    >
      {/* Dual Leader Portrait Container: Balanced waist-up editorial duo scaled proportionally to viewport height */}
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
        {/* Figure 1 (Left - Ketua Umum: Reysa Tridesta Caesyar)
            Full-body source (941x1672) framed waist-up via object-cover object-top + gentle scale so eye-level & shoulder proportions match Figure 2 */}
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

        {/* Figure 2 (Right - Wakil Ketua Umum: Muhammad Riksa Biantara)
            Square waist-up source (1254x1254) aligned cleanly at bottom edge beside Ketua Umum */}
        <div
          className="relative z-10 w-[min(48vw,30.5dvh)] sm:w-[260px] md:w-[318px] lg:w-[355px] xl:w-[395px] 2xl:w-[430px] aspect-square flex-shrink-0 overflow-hidden"
          style={{
            filter: "drop-shadow(0 14px 22px rgba(61, 15, 22, 0.20))",
          }}
        >
          <Image
            src={ketuaPhoto}
            alt={`${ketua.name} - ${ketua.role}`}
            fill
            priority
            sizes="(max-width: 640px) 225px, (max-width: 1024px) 318px, 430px"
            className="object-contain object-bottom"
          />
        </div>
      </motion.div>
    </div>
  );
};
