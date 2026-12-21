"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { Target, ShieldCheck, Layers } from "lucide-react";
import Link from "next/link";
import { Cabinet } from "@/types/domain";
import { OFFICIAL_VISION, OFFICIAL_MISSION_ITEMS } from "@/lib/constants/visi-misi";

interface CabinetHeaderHeroProps {
  cabinet?: Cabinet;
}

export const CabinetHeaderHero: React.FC<CabinetHeaderHeroProps> = ({ cabinet }) => {
  if (!cabinet) {
    return (
      <section className="relative w-full pt-8 pb-8 text-center text-sm font-ui text-neutral-dark">
        Memuat profil kabinet aktif...
      </section>
    );
  }
  return (
    <section className="relative w-full pt-4 pb-8">
      {/* Central Identity: Logo on Top, Name of Cabinet Below */}
      <div className="flex flex-col items-center justify-center text-center max-w-4xl mx-auto space-y-6">
        
        {/* Periode Badge */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gold-100/80 border border-gold-300 text-brand-burgundy text-xs font-ui font-semibold uppercase tracking-wider shadow-sm tabular-nums"
        >
          <span className="w-2 h-2 rounded-full bg-status-success animate-pulse motion-reduce:animate-none" />
          <span>Kabinet Aktif • {cabinet.period_start.slice(0, 4)} / {cabinet.period_end.slice(0, 4)}</span>
        </motion.div>

        {/* 1. LOGO KABINET DI TENGAH */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 0.8, 0.3, 1] }}
          className="relative group"
        >
          <div className="w-32 h-32 sm:w-36 sm:h-36 lg:w-40 lg:h-40 rounded-full bg-gradient-to-b from-surface-white via-surface-warm-white to-surface-blush-mist border border-neutral-border hover:border-brand-antique-gold/60 shadow-card p-5 flex items-center justify-center relative transition-colors duration-300">
            <div className="absolute inset-2 rounded-full border border-brand-antique-gold/25 pointer-events-none" />
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 group-hover:scale-105 transition-transform duration-300">
              <Image
                src="/assets/assets_logo/logo_ARTHAKARSA.PNG"
                alt="Logo Kabinet ARTHAKARSA"
                fill
                priority
                className="object-contain"
              />
            </div>
          </div>
        </motion.div>

        {/* 2. NAMA KABINET DI BAWAH LOGO */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15, ease: [0.22, 0.8, 0.3, 1] }}
          className="space-y-3"
        >
          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-wine-950 tracking-tight">
            KABINET <span className="text-brand-burgundy uppercase">ARTHAKARSA</span>
          </h1>
          <p className="font-ui text-sm sm:text-base text-neutral-dark font-medium max-w-2xl mx-auto leading-relaxed">
            HIPMI Perguruan Tinggi Universitas Telkom Masa Bakti 2026–2027
          </p>
          <div className="max-w-2xl mx-auto pt-1">
            <p className="font-ui text-xs sm:text-sm text-brand-burgundy italic bg-gold-50/70 border border-gold-300/60 rounded-2xl p-3.5 sm:p-4 shadow-sm leading-relaxed">
              &ldquo;{cabinet.philosophy}&rdquo;
            </p>
          </div>
        </motion.div>
      </div>

      {/* Visi & 5 Misi Strategis Cards */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 0.8, 0.3, 1] }}
        className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mt-10 max-w-6xl mx-auto"
      >
        {/* Visi Strategis Card */}
        <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border hover:border-brand-antique-gold/60 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute top-0 left-6 right-6 h-0.5 bg-gradient-to-r from-transparent via-brand-antique-gold to-transparent" />
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-brand-burgundy font-ui font-bold text-xs uppercase tracking-wider">
              <Target className="w-4 h-4 text-brand-burgundy shrink-0" />
              <span>Visi Strategis</span>
            </div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-wine-950 leading-snug">
              Episentrum Pengusaha Muda Berdaya Saing Global
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark leading-relaxed font-normal">
              {OFFICIAL_VISION}
            </p>
          </div>
          <div className="pt-4 mt-4 border-t border-neutral-border flex items-center justify-between text-[11px] text-gold-700 font-ui font-semibold tracking-wider uppercase">
            <span>ARTHAKARSA EXCELLENCE</span>
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          </div>
        </div>

        {/* 5 Misi Strategis Card */}
        <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border hover:border-brand-antique-gold/60 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute top-0 left-6 right-6 h-0.5 bg-gradient-to-r from-transparent via-brand-burgundy to-transparent" />
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-brand-burgundy font-ui font-bold text-xs uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-brand-burgundy shrink-0" />
              <h2 className="font-ui font-bold text-xs uppercase tracking-wider text-brand-burgundy">
                5 Misi Strategis
              </h2>
            </div>
            <ul className="font-ui text-xs sm:text-sm text-neutral-dark space-y-3">
              {OFFICIAL_MISSION_ITEMS.map((m) => {
                const Icon = m.icon;
                return (
                  <li key={m.num} className="flex items-start gap-2.5 leading-relaxed">
                    <span className="w-6 h-6 rounded-full bg-gold-100 border border-gold-300 text-brand-burgundy font-ui tabular-nums text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {m.num}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-wine-950 font-semibold text-xs sm:text-sm">
                        <Icon className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                        <span>{m.title}</span>
                      </div>
                      <p className="text-xs text-neutral-dark leading-relaxed">{m.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="pt-4 mt-4 border-t border-neutral-border flex items-center justify-between text-xs text-brand-burgundy font-ui font-semibold">
            <Link
              href="/organisasi/program-kerja"
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 hover:underline"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Katalog Lengkap Program Kerja</span>
            </Link>
          </div>
        </div>
      </motion.div>
    </section>
  );
};
