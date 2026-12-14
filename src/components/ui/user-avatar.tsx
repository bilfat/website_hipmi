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
        className={`${className} object-cover shrink-0 border border-[#E8B577]/45 bg-[#FCF8F6] shadow-sm`}
      />
    );
  }

  return (
    <div
      className={`${className} bg-gradient-to-br from-[#5A1722] to-[#3D0F16] text-[#F5D6A8] font-bold ${textClassName} flex items-center justify-center shrink-0 shadow-sm border border-[#E8B577]/40`}
      aria-label={name || "Pengguna"}
    >
      {getInitials(name)}
    </div>
  );
}
