"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

interface EditorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: string;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const WIDTH_CLASSES: Record<NonNullable<EditorialModalProps["maxWidth"]>, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-3xl",
  "2xl": "max-w-4xl",
};

export function EditorialModal({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  maxWidth = "lg",
  children,
  footer,
}: EditorialModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="editorial-modal-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-wine-950/55 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Modal Surface */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className={`relative z-10 w-full ${WIDTH_CLASSES[maxWidth]} max-h-[90dvh] flex flex-col rounded-xl sm:rounded-2xl bg-[#FFFDFB] border border-[#E6DCD6] shadow-[0_20px_50px_rgba(61,15,22,0.18)] overflow-hidden`}
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E9E1DC] bg-[#FCF8F6]/80 flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1 min-w-0">
                {badge && (
                  <span className="inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                    {badge}
                  </span>
                )}
                <h2
                  id="editorial-modal-title"
                  className="font-serif text-base sm:text-xl font-bold text-wine-950 leading-snug"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-xs text-neutral-dark leading-relaxed">
                    {subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] rounded-full bg-white border border-[#E9E1DC] text-neutral-dark hover:text-brand-burgundy hover:border-brand-burgundy/30 flex items-center justify-center shrink-0 transition-colors active:scale-95 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 overflow-y-auto flex-1 min-h-0">
              {children}
            </div>

            {/* Optional Footer */}
            {footer && (
              <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-[#E9E1DC] bg-[#FCF8F6]/80 flex flex-wrap items-center justify-end gap-2 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
