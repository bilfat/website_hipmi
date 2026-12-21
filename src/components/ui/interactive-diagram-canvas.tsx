"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Move, ZoomIn, ZoomOut } from "lucide-react";

interface InteractiveDiagramCanvasProps {
  contentWidth: number;
  contentHeight?: number;
  viewportClassName?: string;
  hintText?: string;
  resetKey?: string;
  children: React.ReactNode;
}

interface Point {
  x: number;
  y: number;
}

export function InteractiveDiagramCanvas({
  contentWidth,
  contentHeight = 520,
  viewportClassName = "h-[360px] sm:h-[460px] lg:h-auto",
  hintText = "Cubit layar atau klik +/− untuk zoom • Geser untuk jelajahi",
  resetKey,
  children,
}: InteractiveDiagramCanvasProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [transform, setTransform] = useState({ scale: 1, x: 0, y: 0 });
  const [fitScale, setFitScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);

  const transformRef = useRef(transform);
  transformRef.current = transform;

  const pointersRef = useRef<Map<number, Point>>(new Map());
  const panOriginRef = useRef<{ pointer: Point; tx: number; ty: number } | null>(null);
  const pinchOriginRef = useRef<{
    distance: number;
    scale: number;
    tx: number;
    ty: number;
    midX: number;
    midY: number;
  } | null>(null);
  const hasDraggedRef = useRef(false);
  const userInteractedRef = useRef(false);

  const clampScale = useCallback(
    (next: number) => Math.min(2.2, Math.max(Math.min(0.24, fitScale * 0.85), next)),
    [fitScale]
  );

  const computeCenteredFit = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    if (rect.width <= 0) return;

    const measuredH = contentRef.current?.offsetHeight || contentHeight;
    const horizontalFit = Math.min(1, Math.max(0.24, (rect.width - 20) / contentWidth));
    const verticalFit =
      rect.height > 0 && rect.width < 1024
        ? Math.min(1, Math.max(0.24, (rect.height - 20) / measuredH))
        : 1;
    const nextFit = Number(Math.min(horizontalFit, verticalFit).toFixed(3));
    const nextX = (rect.width - contentWidth * nextFit) / 2;
    const nextY = rect.height > 0 ? Math.max(8, (rect.height - measuredH * nextFit) / 2) : 0;

    setFitScale(nextFit);
    setTransform({ scale: nextFit, x: nextX, y: nextY });
  }, [contentWidth, contentHeight]);

  useEffect(() => {
    userInteractedRef.current = false;
    computeCenteredFit();
  }, [computeCenteredFit, resetKey]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (!userInteractedRef.current) {
        computeCenteredFit();
      }
    });
    observer.observe(vp);
    return () => observer.disconnect();
  }, [computeCenteredFit]);

  const zoomAtPoint = useCallback(
    (nextScaleRaw: number, clientX?: number, clientY?: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const focalX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const focalY = clientY !== undefined ? clientY - rect.top : rect.height / 2;

      const current = transformRef.current;
      const nextScale = clampScale(nextScaleRaw);
      if (nextScale === current.scale) return;

      const ratio = nextScale / current.scale;
      const nextX = focalX - (focalX - current.x) * ratio;
      const nextY = focalY - (focalY - current.y) * ratio;

      userInteractedRef.current = true;
      setTransform({ scale: nextScale, x: nextX, y: nextY });
    },
    [clampScale]
  );

  const handleReset = () => {
    userInteractedRef.current = false;
    computeCenteredFit();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("[data-canvas-control]")) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      hasDraggedRef.current = false;
      setIsDragging(true);
      panOriginRef.current = {
        pointer: { x: e.clientX, y: e.clientY },
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
      pinchOriginRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const vpRect = viewportRef.current?.getBoundingClientRect();
      pinchOriginRef.current = {
        distance: Math.hypot(dx, dy) || 1,
        scale: transformRef.current.scale,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
        midX: (p1.x + p2.x) / 2 - (vpRect?.left ?? 0),
        midY: (p1.y + p2.y) / 2 - (vpRect?.top ?? 0),
      };
      panOriginRef.current = null;
      hasDraggedRef.current = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchOriginRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
      const origin = pinchOriginRef.current;
      const nextScale = clampScale(origin.scale * (dist / origin.distance));
      const ratio = nextScale / origin.scale;
      userInteractedRef.current = true;
      setTransform({
        scale: nextScale,
        x: origin.midX - (origin.midX - origin.tx) * ratio,
        y: origin.midY - (origin.midY - origin.ty) * ratio,
      });
      return;
    }

    if (pointersRef.current.size === 1 && panOriginRef.current) {
      const origin = panOriginRef.current;
      const dx = e.clientX - origin.pointer.x;
      const dy = e.clientY - origin.pointer.y;
      if (Math.hypot(dx, dy) > 6) {
        hasDraggedRef.current = true;
        userInteractedRef.current = true;
        setTransform((prev) => ({
          ...prev,
          x: origin.tx + dx,
          y: origin.ty + dy,
        }));
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchOriginRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      panOriginRef.current = null;
      setIsDragging(false);
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      panOriginRef.current = {
        pointer: remaining,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAtPoint(transformRef.current.scale * factor, e.clientX, e.clientY);
  };

  return (
    <div className="space-y-2.5">
      {/* Subtle Instruction Strip & Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-dark">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-neutral-border text-brand-dark-wine font-medium">
          <Move className="w-3.5 h-3.5 text-brand-burgundy shrink-0" aria-hidden="true" />
          <span>{hintText}</span>
        </span>

        <div
          data-canvas-control
          className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-neutral-border shadow-sm"
        >
          <button
            type="button"
            onClick={() => zoomAtPoint(transform.scale / 1.2)}
            aria-label="Perkecil kanvas"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-surface-warm-white text-brand-dark-wine flex items-center justify-center transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-1.5 font-ui text-xs font-bold text-brand-burgundy tabular-nums min-w-[44px] text-center">
            {Math.round(transform.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomAtPoint(transform.scale * 1.2)}
            aria-label="Perbesar kanvas"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-surface-warm-white text-brand-dark-wine flex items-center justify-center transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Sesuaikan layar"
            className="min-h-[44px] px-3 rounded-full bg-surface-warm-white hover:bg-brand-burgundy hover:text-white border border-neutral-border text-xs font-semibold text-brand-dark-wine inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pas</span>
          </button>
        </div>
      </div>

      {/* Bounded Interactive Pan & Pinch-Zoom Stage */}
      <div
        ref={viewportRef}
        tabIndex={0}
        role="region"
        aria-label="Kanvas diagram interaktif"
        onKeyDown={(e) => {
          if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            zoomAtPoint(transformRef.current.scale * 1.2);
          } else if (e.key === "-") {
            e.preventDefault();
            zoomAtPoint(transformRef.current.scale / 1.2);
          } else if (e.key === "0") {
            e.preventDefault();
            handleReset();
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            userInteractedRef.current = true;
            setTransform((p) => ({ ...p, x: p.x + 40 }));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            userInteractedRef.current = true;
            setTransform((p) => ({ ...p, x: p.x - 40 }));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            userInteractedRef.current = true;
            setTransform((p) => ({ ...p, y: p.y + 40 }));
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            userInteractedRef.current = true;
            setTransform((p) => ({ ...p, y: p.y - 40 }));
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onPointerLeave={handlePointerUpOrCancel}
        onWheel={handleWheel}
        onClickCapture={(e) => {
          if (hasDraggedRef.current) {
            e.stopPropagation();
            e.preventDefault();
            hasDraggedRef.current = false;
          }
        }}
        style={{
          touchAction: "none",
          backgroundImage:
            "radial-gradient(rgba(90, 23, 34, 0.11) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
        className={`relative w-full overflow-hidden rounded-2xl border border-brand-antique-gold/45 bg-surface-white shadow-inner select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        } ${viewportClassName}`}
      >
        <div
          ref={contentRef}
          style={{
            width: `${contentWidth}px`,
            transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
            transformOrigin: "0 0",
          }}
          className="will-change-transform"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
