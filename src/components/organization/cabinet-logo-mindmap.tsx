"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { InteractiveDiagramCanvas } from "@/components/ui/interactive-diagram-canvas";

interface LogoShardItem {
  id: string;
  name: string;
  category: "left" | "right";
  description: string;
  asset: string;
  accent: string;
  tag: string;
  fullPhilosophy: string;
}

const SHARD_ITEMS: LogoShardItem[] = [
  // SISI KIRI (3 Elemen)
  {
    id: "api",
    name: "Api",
    category: "left",
    description: "Semangat, keberanian, dan dorongan untuk bertindak.",
    asset: "/assets/assets_pecahan_logo/03_alur_dinamis_kolaborasi_merah.png",
    accent: "from-rose-500 to-brand-burgundy",
    tag: "SPIRIT & COURAGE",
    fullPhilosophy:
      "Melambangkan kobaran semangat pantang menyerah, keberanian mengambil risiko terukur, dan energi progresif mahasiswa wirausaha Telkom University dalam melahirkan inovasi bernilai tambah.",
  },
  {
    id: "daun",
    name: "Daun",
    category: "left",
    description: "Pertumbuhan, keberlanjutan, dan kontribusi yang berdampak.",
    asset: "/assets/assets_pecahan_logo/04_lengkung_penopang_keberlanjutan_emas.png",
    accent: "from-emerald-600 to-gold-500",
    tag: "GROWTH & SUSTAINABILITY",
    fullPhilosophy:
      "Mencerminkan pertumbuhan bisnis yang organik dan berkesinambungan. Menjaga keseimbangan antara profitabilitas usaha, kelestarian lingkungan, serta kontribusi sosial yang nyata bagi almamater dan masyarakat.",
  },
  {
    id: "gelombang",
    name: "Gelombang",
    category: "left",
    description: "Pergerakan, kolaborasi, dan dinamika organisasi.",
    asset: "/assets/assets_pecahan_logo/04_lengkung_penopang_keberlanjutan_emas.png",
    accent: "from-gold-400 to-brand-burgundy",
    tag: "DYNAMICS & SYNERGY",
    fullPhilosophy:
      "Irama gerak organisasi yang lincah dan adaptif terhadap arus disrupsi. Menghubungkan seluruh kompartemen, bidang, alumni, dan pemangku kepentingan dalam satu frekuensi kolaborasi tanpa sekat.",
  },

  // SISI KANAN (3 Elemen)
  {
    id: "sayap",
    name: "Sayap",
    category: "right",
    description: "Inovasi, perluasan peluang, dan keberanian melampaui batas.",
    asset: "/assets/assets_pecahan_logo/02_siluet_arah_pertumbuhan_emas.png",
    accent: "from-gold-300 to-gold-600",
    tag: "INNOVATION & VISION",
    fullPhilosophy:
      "Membentangkan sayap eksplorasi wirausaha muda untuk menembus pasar nasional hingga global. Daya cipta inovasi yang bebas membubung tinggi dengan visi visioner ke masa depan ekonomi digital.",
  },
  {
    id: "pilar",
    name: "Pilar",
    category: "right",
    description: "Fondasi yang kuat, integritas, dan konsistensi dalam berkarya.",
    asset: "/assets/assets_pecahan_logo/05_lengkung_fondasi_ekosistem_burgundy.png",
    accent: "from-brand-burgundy to-brand-darkWine",
    tag: "FOUNDATION & INTEGRITY",
    fullPhilosophy:
      "Tiang penyangga organisasi yang kokoh berasaskan tata kelola transparan, akuntabilitas birokrasi, kepatuhan legalitas, dan etika kepemimpinan yang berintegritas tinggi.",
  },
  {
    id: "bintang",
    name: "Bintang",
    category: "right",
    description: "Cita-cita, keunggulan, dan dampak nyata bagi lingkungan sekitar.",
    asset: "/assets/assets_pecahan_logo/01_bintang_nilai_dan_dampak.png",
    accent: "from-amber-400 to-gold-500",
    tag: "EXCELLENCE & IMPACT",
    fullPhilosophy:
      "Titik pandu keunggulan moral dan prestasi kader. Menjadi teladan yang menerangi ekosistem kewirausahaan kampus serta menorehkan jejak kemanfaatan nyata yang abadi.",
  },
];

export const CabinetLogoMindmap: React.FC = () => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const leftShards = SHARD_ITEMS.filter((s) => s.category === "left");
  const rightShards = SHARD_ITEMS.filter((s) => s.category === "right");

  const activeShard = SHARD_ITEMS.find((s) => s.id === (selectedId || hoveredId));

  return (
    <section className="relative w-full py-8 sm:py-12 overflow-hidden rounded-xl sm:rounded-2xl bg-gradient-to-b from-surface-warm-white via-surface-blush-mist to-surface-soft-rose border border-neutral-border shadow-card p-4 sm:p-6 lg:p-10">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto mb-6 sm:mb-10 space-y-2.5 sm:space-y-3 relative z-20">
        <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-wine-950 tracking-tight">
          Makna Pecahan Lambang <span className="text-brand-burgundy italic">ARTHAKARSA</span>
        </h2>
        <p className="font-ui text-xs sm:text-sm text-neutral-muted max-w-2xl mx-auto leading-relaxed">
          Setiap lengkung, siluet, dan alur lambang merupakan kesatuan nilai terpadu yang memandu gerak kepemimpinan Kabinet HIPMI PT Universitas Telkom.
        </p>
      </div>

      {/* INTERACTIVE RADIAL MINDMAP CANVAS (All viewports: mobile, tablet & desktop) */}
      <div className="relative z-20 max-w-6xl mx-auto">
        <InteractiveDiagramCanvas
          contentWidth={1020}
          contentHeight={496}
          viewportClassName="h-[280px] sm:h-[400px] lg:h-[520px]"
          hintText="Cubit layar atau klik + − untuk zoom • Geser kanvas • Ketuk elemen untuk detail"
        >
          <div className="relative w-[1000px] h-[480px] mx-2.5 my-2">
        {/* SVG Curved Connecting Lines & Nodes */}
        <svg
          viewBox="0 0 1000 480"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="mindmap-line-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#AF7D66" stopOpacity="0.4" />
              <stop offset="50%" stopColor="#5A1722" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#E8B577" stopOpacity="0.5" />
            </linearGradient>
          </defs>

          {/* SISI KIRI: Line 1 (Api - Top Left) */}
          <path
            d="M 370 170 C 330 170 340 75 295 75"
            stroke={hoveredId === "api" ? "#5A1722" : "url(#mindmap-line-grad)"}
            strokeWidth={hoveredId === "api" ? "3" : "1.8"}
            className="transition-all duration-300"
          />
          <circle cx="370" cy="170" r="4.5" fill="#AF7D66" />
          <circle cx="295" cy="75" r="4.5" fill="#5A1722" />

          {/* SISI KIRI: Line 2 (Daun - Mid Left) */}
          <path
            d="M 355 240 L 295 240"
            stroke={hoveredId === "daun" ? "#5A1722" : "url(#mindmap-line-grad)"}
            strokeWidth={hoveredId === "daun" ? "3" : "1.8"}
            className="transition-all duration-300"
          />
          <circle cx="355" cy="240" r="4.5" fill="#AF7D66" />
          <circle cx="295" cy="240" r="4.5" fill="#5A1722" />

          {/* SISI KIRI: Line 3 (Gelombang - Bottom Left) */}
          <path
            d="M 370 310 C 330 310 340 405 295 405"
            stroke={hoveredId === "gelombang" ? "#5A1722" : "url(#mindmap-line-grad)"}
            strokeWidth={hoveredId === "gelombang" ? "3" : "1.8"}
            className="transition-all duration-300"
          />
          <circle cx="370" cy="310" r="4.5" fill="#AF7D66" />
          <circle cx="295" cy="405" r="4.5" fill="#5A1722" />

          {/* SISI KANAN: Line 4 (Sayap - Top Right) */}
          <path
            d="M 630 170 C 670 170 660 75 705 75"
            stroke={hoveredId === "sayap" ? "#5A1722" : "url(#mindmap-line-grad)"}
            strokeWidth={hoveredId === "sayap" ? "3" : "1.8"}
            className="transition-all duration-300"
          />
          <circle cx="630" cy="170" r="4.5" fill="#AF7D66" />
          <circle cx="705" cy="75" r="4.5" fill="#5A1722" />

          {/* SISI KANAN: Line 5 (Pilar - Mid Right) */}
          <path
            d="M 645 240 L 705 240"
            stroke={hoveredId === "pilar" ? "#5A1722" : "url(#mindmap-line-grad)"}
            strokeWidth={hoveredId === "pilar" ? "3" : "1.8"}
            className="transition-all duration-300"
          />
          <circle cx="645" cy="240" r="4.5" fill="#AF7D66" />
          <circle cx="705" cy="240" r="4.5" fill="#5A1722" />

          {/* SISI KANAN: Line 6 (Bintang - Bottom Right) */}
          <path
            d="M 630 310 C 670 310 660 405 705 405"
            stroke={hoveredId === "bintang" ? "#5A1722" : "url(#mindmap-line-grad)"}
            strokeWidth={hoveredId === "bintang" ? "3" : "1.8"}
            className="transition-all duration-300"
          />
          <circle cx="630" cy="310" r="4.5" fill="#AF7D66" />
          <circle cx="705" cy="405" r="4.5" fill="#5A1722" />
        </svg>

        {/* LEFT COLUMN: 3 Shard Cards */}
        <div className="absolute left-0 top-0 bottom-0 w-[295px] flex flex-col justify-between z-20 py-2">
          {leftShards.map((shard) => {
            const isHovered = hoveredId === shard.id;
            const isSelected = selectedId === shard.id;

            return (
              <motion.button
                key={shard.id}
                type="button"
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredId(shard.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setSelectedId(selectedId === shard.id ? null : shard.id)}
                whileHover={{ scale: 1.03, x: -4 }}
                className={`w-full text-left p-3.5 pr-4 rounded-full bg-surface-white border transition-all duration-300 cursor-pointer flex items-center gap-3.5 relative group ${
                  isHovered || isSelected
                    ? "border-brand-burgundy shadow-card-hover ring-2 ring-brand-burgundy/15"
                    : "border-neutral-border hover:border-brand-antique-gold/60 shadow-card"
                }`}
              >
                {/* Visual Icon */}
                <div className="w-12 h-12 relative flex-shrink-0 p-1.5 rounded-full bg-surface-ivory border border-neutral-border flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Image
                    src={shard.asset}
                    alt={shard.name}
                    width={36}
                    height={36}
                    className="object-contain"
                  />
                </div>

                {/* Text Content */}
                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-bold text-sm sm:text-base text-neutral-black group-hover:text-brand-burgundy transition-colors leading-tight">
                    {shard.name}
                  </h3>
                  <p className="font-ui text-[11px] text-neutral-muted line-clamp-2 mt-0.5 leading-snug">
                    {shard.description}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* CENTER NODE: Master ARTHAKARSA Emblem */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-auto">
          <motion.div
            className="w-64 h-64 rounded-full bg-gradient-to-b from-surface-white via-surface-warm-white to-surface-blush-mist border border-neutral-border shadow-floating p-4 flex flex-col items-center justify-center text-center group relative"
            whileHover={{ scale: 1.04 }}
            transition={{ duration: 0.25 }}
          >
            {/* Inner ring */}
            <div className="absolute inset-2 rounded-full border border-brand-antique-gold/30 pointer-events-none" />

            {/* Master Logo Image */}
            <div className="relative w-24 h-24 group-hover:scale-105 transition-transform duration-300">
              <Image
                src="/assets/assets_logo/logo_ARTHAKARSA.PNG"
                alt="Logo Master ARTHAKARSA"
                fill
                className="object-contain"
                priority
              />
            </div>

            {/* Emblem Typography */}
            <div className="mt-2 space-y-0.5">
              <span className="block font-display font-extrabold text-base tracking-wide text-brand-burgundy uppercase">
                ARTHAKARSA
              </span>
              <span className="block font-ui text-[11px] tracking-[0.16em] font-semibold text-wine-950/75 uppercase">
                — KABINET HIPMI —
              </span>
              <span className="inline-block font-ui tabular-nums text-[11px] text-gold-700 font-semibold tracking-wider">
                2026 / 2027
              </span>
            </div>
          </motion.div>
        </div>

        {/* RIGHT COLUMN: 3 Shard Cards */}
        <div className="absolute right-0 top-0 bottom-0 w-[295px] flex flex-col justify-between z-20 py-2">
          {rightShards.map((shard) => {
            const isHovered = hoveredId === shard.id;
            const isSelected = selectedId === shard.id;

            return (
              <motion.button
                key={shard.id}
                type="button"
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredId(shard.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setSelectedId(selectedId === shard.id ? null : shard.id)}
                whileHover={{ scale: 1.03, x: 4 }}
                className={`w-full text-left p-3.5 pl-4 rounded-full bg-surface-white border transition-all duration-300 cursor-pointer flex items-center gap-3.5 relative group ${
                  isHovered || isSelected
                    ? "border-brand-burgundy shadow-card-hover ring-2 ring-brand-burgundy/15"
                    : "border-neutral-border hover:border-brand-antique-gold/60 shadow-card"
                }`}
              >
                {/* Visual Icon */}
                <div className="w-12 h-12 relative flex-shrink-0 p-1.5 rounded-full bg-surface-ivory border border-neutral-border flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Image
                    src={shard.asset}
                    alt={shard.name}
                    width={36}
                    height={36}
                    className="object-contain"
                  />
                </div>

                {/* Text Content */}
                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-bold text-sm sm:text-base text-neutral-black group-hover:text-brand-burgundy transition-colors leading-tight">
                    {shard.name}
                  </h3>
                  <p className="font-ui text-[11px] text-neutral-muted line-clamp-2 mt-0.5 leading-snug">
                    {shard.description}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
          </div>
        </InteractiveDiagramCanvas>
      </div>

      {/* INTERACTIVE EXPANDED PHILOSOPHY DRAWER */}
      <AnimatePresence>
        {activeShard && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.25 }}
            className="mt-6 sm:mt-8 p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-white border border-brand-antique-gold/60 shadow-card relative z-30 max-w-4xl mx-auto flex flex-col sm:flex-row items-center sm:items-start gap-4"
          >
            <div className="w-14 h-14 relative flex-shrink-0 p-1.5 rounded-xl bg-gold-50 border border-gold-300 flex items-center justify-center">
              <Image
                src={activeShard.asset}
                alt={activeShard.name}
                width={40}
                height={40}
                className="object-contain"
              />
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left space-y-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="text-[11px] font-ui font-bold uppercase tracking-wider text-brand-burgundy px-2 py-0.5 rounded bg-gold-100 border border-gold-300">
                  {activeShard.tag}
                </span>
                <span className="font-display font-bold text-base text-neutral-black">
                  Filosofi Bagian: {activeShard.name}
                </span>
              </div>
              <p className="font-ui text-xs sm:text-sm text-neutral-dark leading-relaxed pt-1">
                {activeShard.fullPhilosophy}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
