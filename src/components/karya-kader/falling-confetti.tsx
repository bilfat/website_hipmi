"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

interface ConfettiPiece {
  id: number;
  x: number; // percentage from 0 to 100
  size: number;
  color: string;
  delay: number;
  duration: number;
  rotate: number;
  isRibbon: boolean;
  isBurst: boolean;
}

const CONFETTI_COLORS = [
  "#E8B577", // brand-antique-gold
  "#D48527", // gold-500
  "#FDF7F2", // brand-warm-ivory
  "#5A1722", // brand-burgundy
  "#AF7D66", // brand-muted-copper
  "#3D0F16", // brand-dark-wine
  "#B83A42", // status-error
];

export function FallingConfetti({ triggerBurst = 0 }: { triggerBurst?: number }) {
  const prefersReducedMotion = useReducedMotion();
  const [pieces, setPieces] = useState<ConfettiPiece[]>([]);
  const [burstPieces, setBurstPieces] = useState<ConfettiPiece[]>([]);

  // Generate initial ambient falling confetti
  useEffect(() => {
    if (prefersReducedMotion) {
      setPieces([]);
      return;
    }
    const ambientPieces: ConfettiPiece[] = Array.from({ length: 28 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100,
      size: Math.random() * 8 + 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      delay: Math.random() * 5,
      duration: Math.random() * 4 + 4,
      rotate: Math.random() * 360,
      isRibbon: Math.random() > 0.6,
      isBurst: false,
    }));
    setPieces(ambientPieces);
  }, [prefersReducedMotion]);

  // Extra burst when user clicks "Rayakan Prestasi"
  useEffect(() => {
    if (prefersReducedMotion || triggerBurst <= 0) return;
    const extra: ConfettiPiece[] = Array.from({ length: 35 }).map((_, i) => ({
      id: Date.now() + i,
      x: Math.random() * 95 + 2.5,
      size: Math.random() * 10 + 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      delay: Math.random() * 0.5,
      duration: Math.random() * 2.5 + 2.5,
      rotate: Math.random() * 720,
      isRibbon: Math.random() > 0.5,
      isBurst: true,
    }));
    setBurstPieces(extra);

    const timer = setTimeout(() => {
      setBurstPieces([]);
    }, 5500);
    return () => clearTimeout(timer);
  }, [triggerBurst, prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  const allPieces = [...pieces, ...burstPieces];

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {allPieces.map((p) => (
        <motion.div
          key={p.id}
          initial={{
            opacity: 0,
            y: "-10%",
            left: `${p.x}%`,
            rotate: 0,
          }}
          animate={{
            opacity: [0, 1, 1, 0.8, 0],
            y: ["-10%", "110%"],
            left: [`${p.x}%`, `${Math.max(0, Math.min(100, p.x + Math.sin(p.id) * 6))}%`],
            rotate: [p.rotate, p.rotate + 360 + (p.id % 2 === 0 ? 180 : -180)],
            scaleX: [1, 0.3, 1, 0.2, 1],
          }}
          transition={{
            duration: p.duration,
            repeat: p.isBurst ? 0 : Infinity,
            delay: p.delay,
            ease: "easeInOut",
          }}
          style={{
            position: "absolute",
            top: 0,
            width: p.isRibbon ? `${p.size * 1.8}px` : `${p.size}px`,
            height: p.isRibbon ? `${p.size * 0.5}px` : `${p.size}px`,
            backgroundColor: p.color,
            borderRadius: p.isRibbon ? "2px" : "3px",
          }}
        />
      ))}
    </div>
  );
}
