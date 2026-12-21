import React from "react";

interface BrandLoaderProps {
  message?: string;
  size?: "sm" | "md" | "lg";
}

export function BrandLoader({
  message = "Menyiapkan pengalaman HIPMI CENTRAL...",
  size = "md",
}: BrandLoaderProps) {
  const outerSize =
    size === "sm" ? "h-14 w-14" : size === "lg" ? "h-28 w-28" : "h-24 w-24";
  const innerSize =
    size === "sm" ? "h-10 w-10" : size === "lg" ? "h-[88px] w-[88px]" : "h-[72px] w-[72px]";
  const logoSize =
    size === "sm" ? "h-6 w-6" : size === "lg" ? "h-14 w-14" : "h-11 w-11";

  return (
    <div
      className="flex flex-col items-center justify-center p-8 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center">
        {/* Soft warm halo */}
        <div
          className={`absolute rounded-full bg-brand-antique-gold/15 blur-md animate-pulse motion-reduce:animate-none ${outerSize}`}
        />
        {/* Outer fast smooth orbital spinner */}
        <div
          className={`animate-spin motion-reduce:animate-none rounded-full border-[3px] border-brand-antique-gold/35 border-t-brand-burgundy border-r-brand-burgundy/60 ${outerSize}`}
          style={{ animationDuration: "0.95s" }}
        />
        {/* Inner counter-rotating dashed ring */}
        <div
          className={`animate-spin-reverse motion-reduce:animate-none absolute rounded-full border-2 border-dashed border-accent-soft-gold/65 ${innerSize}`}
        />
        {/* Center Logo/Emblem */}
        <div className="absolute flex items-center justify-center">
          <img
            src="/assets/assets_logo/logo_ARTHAKARSA.PNG"
            alt=""
            className={`object-contain ${logoSize}`}
          />
        </div>
      </div>
      {message && (
        <p className="mt-4 font-ui text-sm text-neutral-muted tracking-wide animate-pulse motion-reduce:animate-none">
          {message}
        </p>
      )}
    </div>
  );
}
