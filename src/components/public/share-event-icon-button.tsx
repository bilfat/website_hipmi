"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

interface ShareEventIconButtonProps {
  eventId: string;
  eventTitle: string;
  className?: string;
}

export function ShareEventIconButton({
  eventId,
  eventTitle,
  className = "",
}: ShareEventIconButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/aktivitas/agenda/${eventId}`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: eventTitle,
          text: `${eventTitle} — HIPMI PT Universitas Telkom`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleShare()}
      aria-label={copied ? "Tautan acara tersalin" : "Bagikan tautan acara"}
      title={copied ? "Link tersalin" : "Bagikan tautan acara"}
      className={`min-h-[44px] min-w-[44px] w-11 h-11 rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
        copied
          ? "bg-status-success-surface border-emerald-300 text-status-success"
          : "bg-surface-white hover:bg-surface-warm-white border-neutral-border hover:border-brand-burgundy/45 text-brand-burgundy"
      } ${className}`}
    >
      {copied ? (
        <Check className="w-4 h-4" />
      ) : (
        <Share2 className="w-4 h-4" />
      )}
    </button>
  );
}
