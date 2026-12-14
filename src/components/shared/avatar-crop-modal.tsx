"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Maximize2, Minimize2, Move, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

interface AvatarCropModalProps {
  file: File | null;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const FRAME_SIZE = 240;
const OUTPUT_SIZE = 800;

export function AvatarCropModal({
  file,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const [mounted, setMounted] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!file || typeof URL === "undefined") {
      setImageUrl(null);
      setImgSize(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setImgSize(null);
    setOffset({ x: 0, y: 0 });

    const img = new window.Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || 1;
      const naturalH = img.naturalHeight || 1;
      setImgSize({ w: naturalW, h: naturalH });
      // Default: contain-fit if landscape/portrait extreme, or gentle fill centered on face
      const coverScale = Math.max(FRAME_SIZE / naturalW, FRAME_SIZE / naturalH);
      setScale(coverScale);
      setOffset({ x: 0, y: 0 });
    };
    img.src = url;

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const containScale = imgSize
    ? Math.min(FRAME_SIZE / imgSize.w, FRAME_SIZE / imgSize.h)
    : 1;
  const coverScale = imgSize
    ? Math.max(FRAME_SIZE / imgSize.w, FRAME_SIZE / imgSize.h)
    : 1;
  const minScale = Math.max(0.1, containScale * 0.85);
  const maxScale = Math.max(coverScale * 3, 2);

  const applyMode = useCallback((mode: "fit" | "fill") => {
    if (!imgSize) return;
    const next = mode === "fit" ? containScale : coverScale;
    setScale(next);
    setOffset({ x: 0, y: 0 });
  }, [imgSize, containScale, coverScale]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      px: e.clientX,
      py: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const start = dragStartRef.current;
    setOffset({
      x: start.ox + (e.clientX - start.px),
      y: start.oy + (e.clientY - start.py),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleConfirm = async () => {
    if (!file || !imgRef.current || !imgSize || isExporting) return;
    setIsExporting(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        onConfirm(file);
        return;
      }

      // Soft warm background when user chooses "Pas Penuh (Fit)" with letterboxing
      ctx.fillStyle = "#FCF8F6";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const ratio = OUTPUT_SIZE / FRAME_SIZE;
      const drawW = imgSize.w * scale * ratio;
      const drawH = imgSize.h * scale * ratio;
      const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * ratio;
      const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.92),
      );

      if (!blob) {
        onConfirm(file);
        return;
      }

      const baseName = file.name.replace(/\.[^/.]+$/, "") || "avatar";
      const croppedFile = new File([blob], `${baseName}-fit.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
      });
      onConfirm(croppedFile);
    } finally {
      setIsExporting(false);
    }
  };

  if (!mounted || !file || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-crop-title"
    >
      <div
        className="fixed inset-0 bg-wine-950/65 backdrop-blur-sm"
        onClick={onCancel}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-[#FFFDFB] border border-[#E8B577]/45 shadow-[0_24px_64px_rgba(61,15,22,0.28)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E9E1DC] bg-[#FCF8F6]/80 flex items-center justify-between gap-3">
          <div>
            <h3
              id="avatar-crop-title"
              className="font-serif text-base sm:text-lg font-bold text-wine-950"
            >
              Sesuaikan Posisi &amp; Fit Foto
            </h3>
            <p className="text-[11px] text-neutral-dark">
              Geser foto atau atur zoom agar wajah pas di bingkai profil.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Batal sesuaikan foto"
            className="min-w-[40px] min-h-[40px] rounded-full bg-white border border-[#E9E1DC] text-neutral-dark hover:text-brand-burgundy flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Interactive Crop Frame */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                width: `${FRAME_SIZE}px`,
                height: `${FRAME_SIZE}px`,
                touchAction: "none",
              }}
              className={`relative rounded-2xl border-2 border-[#E8B577] bg-[#FCF8F6] overflow-hidden shadow-inner select-none ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              {imageUrl && (
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt="Pratinjau crop foto profil"
                  draggable={false}
                  style={
                    imgSize
                      ? {
                          width: `${imgSize.w * scale}px`,
                          height: `${imgSize.h * scale}px`,
                          left: `calc(50% + ${offset.x}px)`,
                          top: `calc(50% + ${offset.y}px)`,
                          transform: "translate(-50%, -50%)",
                        }
                      : undefined
                  }
                  className="absolute max-w-none pointer-events-none select-none"
                />
              )}

              {/* Subtle circular avatar safe-zone guide */}
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-dashed border-white/75 shadow-[0_0_0_9999px_rgba(61,15,22,0.12)] pointer-events-none"
              />
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-dark">
              <Move className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Seret foto di dalam kotak untuk memposisikan wajah</span>
            </span>
          </div>

          {/* Zoom Slider */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setScale((prev) => Math.max(minScale, prev / 1.15))
                }
                aria-label="Perkecil foto"
                className="min-w-[36px] min-h-[36px] rounded-full border border-[#E9E1DC] bg-white hover:bg-[#FCF8F6] text-wine-950 flex items-center justify-center shrink-0"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                aria-label="Zoom foto profil"
                min={minScale}
                max={maxScale}
                step={0.01}
                value={Math.min(maxScale, Math.max(minScale, scale))}
                onChange={(e) => setScale(parseFloat(e.target.value))}
                className="w-full accent-brand-burgundy cursor-pointer"
              />
              <button
                type="button"
                onClick={() =>
                  setScale((prev) => Math.min(maxScale, prev * 1.15))
                }
                aria-label="Perbesar foto"
                className="min-w-[36px] min-h-[36px] rounded-full border border-[#E9E1DC] bg-white hover:bg-[#FCF8F6] text-wine-950 flex items-center justify-center shrink-0"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Fit / Fill / Reset Preset Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => applyMode("fit")}
                className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 inline-flex items-center gap-1.5"
              >
                <Minimize2 className="w-3.5 h-3.5 text-brand-burgundy" />
                <span>Pas Penuh (Fit)</span>
              </button>
              <button
                type="button"
                onClick={() => applyMode("fill")}
                className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 inline-flex items-center gap-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5 text-brand-burgundy" />
                <span>Isi Bingkai (Fill)</span>
              </button>
              <button
                type="button"
                onClick={() => applyMode("fill")}
                className="min-h-[38px] px-3 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-medium text-neutral-dark inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E9E1DC] bg-[#FCF8F6]/80 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950 hover:bg-[#FCF8F6]"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isExporting || !imgSize}
            onClick={() => void handleConfirm()}
            className="min-h-[40px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isExporting ? "Memproses..." : "Gunakan & Unggah"}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
