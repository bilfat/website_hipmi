"use client";

import React from "react";
import { motion } from "framer-motion";
import { LeadershipProfile } from "./hero-config";

interface HeroIdentityCardsProps {
  leaders: [LeadershipProfile, LeadershipProfile];
  sekjen?: LeadershipProfile | null;
  isReducedMotion?: boolean;
}

function IdentityCard({
  leader,
  className = "",
}: {
  leader: LeadershipProfile;
  className?: string;
}) {
  return (
    <div
      className={`w-full rounded-xl sm:rounded-2xl py-2 px-2.5 sm:py-2.5 sm:px-3 bg-white sm:bg-[#FCF8F6]/95 lg:backdrop-blur-md border border-[#E8B4B8]/45 shadow-[0_4px_14px_rgba(61,15,22,0.08)] hover:shadow-[0_8px_20px_rgba(61,15,22,0.12)] transition-all duration-300 relative group overflow-hidden ${className}`}
    >
      <div className="flex flex-col items-center text-center">
        <span className="font-mono text-[9.5px] sm:text-[10px] font-bold tracking-wider text-brand-burgundy uppercase mb-0.5 flex items-center gap-1 max-w-full">
          <span className="w-1 h-1 rounded-full bg-[#E8B577] inline-block shrink-0" />
          <span className="truncate">{leader.role}</span>
        </span>
        <h2 className="font-display text-[11.5px] sm:text-xs md:text-[13px] font-bold text-neutral-black tracking-tight leading-snug group-hover:text-brand-burgundy transition-colors duration-200 w-full truncate sm:whitespace-normal">
          {leader.name}
        </h2>
        {leader.bio && (
          <p className="font-ui text-[10px] sm:text-[11px] text-neutral-dark mt-0.5 line-clamp-2 leading-tight w-full font-medium">
            {leader.bio}
          </p>
        )}
      </div>
    </div>
  );
}

export const HeroIdentityCards: React.FC<HeroIdentityCardsProps> = ({
  leaders,
  sekjen = null,
  isReducedMotion = false,
}) => {
  const [ketum, waketum] = leaders;

  const editorialEase = [0.22, 0.8, 0.3, 1] as const;

  if (!sekjen) {
    return (
      <motion.div
        className="relative z-40 w-full max-w-[500px] mx-auto px-1 sm:px-2 -mt-7 sm:-mt-10 lg:-mt-12 mb-2 lg:mb-0 pointer-events-auto"
        initial={isReducedMotion ? undefined : { opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.9,
          delay: isReducedMotion ? 0 : 0.38,
          ease: editorialEase,
        }}
      >
        <div className="grid grid-cols-2 gap-2 sm:gap-3 justify-items-center">
          <IdentityCard
            leader={ketum}
            className="max-w-[180px] sm:max-w-[225px] lg:max-w-[240px]"
          />
          <IdentityCard
            leader={waketum}
            className="max-w-[180px] sm:max-w-[225px] lg:max-w-[240px]"
          />
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="relative z-40 w-full max-w-[700px] mx-auto px-1 sm:px-2 -mt-6 sm:-mt-9 lg:-mt-11 mb-2 lg:mb-0 pointer-events-auto"
      initial={isReducedMotion ? undefined : { opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.9,
        delay: isReducedMotion ? 0 : 0.38,
        ease: editorialEase,
      }}
    >
      {/* Mobile (< lg): Ketum front-center card on top row (2-col span centered), Sekjen & Waketum 2-col below
          Desktop (lg+): Horizontal 3-column order matching Sekjen | Ketum | Waketum */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-1.5 sm:gap-2.5 lg:gap-3 justify-items-center">
        <IdentityCard
          leader={sekjen}
          className="order-2 lg:order-1 max-w-[180px] sm:max-w-[215px] lg:max-w-[225px]"
        />
        <IdentityCard
          leader={ketum}
          className="col-span-2 lg:col-span-1 order-1 lg:order-2 max-w-[205px] sm:max-w-[225px] lg:max-w-[235px]"
        />
        <IdentityCard
          leader={waketum}
          className="order-3 lg:order-3 max-w-[180px] sm:max-w-[215px] lg:max-w-[225px]"
        />
      </div>
    </motion.div>
  );
};
