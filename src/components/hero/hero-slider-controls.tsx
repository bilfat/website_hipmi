"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HeroSliderControlsProps {
  totalSlides: number;
  activeSlide: number;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (index: number) => void;
}

export const HeroSliderControls: React.FC<HeroSliderControlsProps> = ({
  totalSlides,
  activeSlide,
  onPrev,
  onNext,
  onSelect,
}) => {
  // Section 10 & 11 Rule:
  // "Jika hanya satu slide, jangan menampilkan kontrol yang tidak memiliki fungsi."
  if (totalSlides <= 1) {
    return null;
  }

  return (
    <div
      className="relative z-50 flex items-center justify-between w-full max-w-7xl mx-auto px-4 sm:px-6 pointer-events-auto select-none"
      aria-label="Kontrol Navigasi Slide Hero"
    >
      {/* Tombol Sebelumnya di sudut kiri bawah */}
      <button
        type="button"
        onClick={onPrev}
        aria-label="Sebelumnya"
        className="w-11 h-11 rounded-full bg-surface-white border border-neutral-border text-brand-burgundy shadow-card hover:bg-brand-burgundy hover:text-white transition-all duration-200 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      {/* Indikator titik di bagian tengah bawah */}
      <div className="flex items-center gap-1">
        {Array.from({ length: totalSlides }).map((_, idx) => {
          const isActive = idx === activeSlide;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Buka Slide ${idx + 1}`}
              aria-current={isActive ? "true" : undefined}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy"
            >
              <span
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  isActive
                    ? "w-8 bg-brand-burgundy shadow-sm"
                    : "w-2.5 bg-surface-soft-rose border border-neutral-border hover:bg-brand-burgundy/45"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Tombol Berikutnya di sudut kanan bawah */}
      <button
        type="button"
        onClick={onNext}
        aria-label="Berikutnya"
        className="w-11 h-11 rounded-full bg-surface-white border border-neutral-border text-brand-burgundy shadow-card hover:bg-brand-burgundy hover:text-white transition-all duration-200 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
};
