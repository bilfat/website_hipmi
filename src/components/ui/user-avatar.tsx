"use client";

import { useEffect, useState } from "react";

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  className?: string;
  textClassName?: string;
}

export function getInitials(name?: string | null): string {
  const parts = (name || "U").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  src,
  name,
  className = "w-8 h-8 rounded-full",
  textClassName = "text-xs",
}: UserAvatarProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const cleanSrc = typeof src === "string" ? src.trim() : "";

  if (cleanSrc && !hasError) {
    return (
      <img
        src={cleanSrc}
        alt={name ? `Foto profil ${name}` : "Foto profil"}
        onError={() => setHasError(true)}
        className={`object-cover object-top shrink-0 border border-brand-antique-gold/45 bg-surface-warm-white shadow-sm ${className}`}
      />
    );
  }

  return (
    <div
      role="img"
      className={`${className} bg-gradient-to-br from-brand-burgundy to-brand-dark-wine text-gold-200 font-bold ${textClassName} flex items-center justify-center shrink-0 shadow-sm border border-brand-antique-gold/40`}
      aria-label={name || "Pengguna"}
    >
      {getInitials(name)}
    </div>
  );
}

interface ProfilePortraitProps {
  src?: string | null;
  name?: string | null;
  className?: string;
}

/** Large frameless profile portrait (no circle, box, border, or shadow wrapper). */
export function ProfilePortrait({
  src,
  name,
  className = "w-44 h-52 sm:w-52 sm:h-60",
}: ProfilePortraitProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const cleanSrc = typeof src === "string" ? src.trim() : "";

  if (cleanSrc && !hasError) {
    return (
      <div className={`${className} mx-auto flex items-end justify-center shrink-0`}>
        <img
          src={cleanSrc}
          alt={name ? `Foto profil ${name}` : "Foto profil"}
          onError={() => setHasError(true)}
          className="w-full h-full object-contain object-bottom block select-none"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={name || "Pengguna"}
      className={`${className} mx-auto flex items-center justify-center font-display text-4xl font-bold text-brand-burgundy/40 select-none`}
    >
      {getInitials(name)}
    </div>
  );
}
