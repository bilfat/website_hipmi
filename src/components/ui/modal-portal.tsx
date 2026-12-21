"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface ModalPortalProps {
  children: React.ReactNode;
  isOpen?: boolean;
  onClose?: () => void;
  lockScroll?: boolean;
}

/**
 * Renders modals directly under `document.body` so parent stacking contexts
 * (such as sticky headers, `relative z-10` containers, transforms, or
 * `overflow-hidden` wrappers) never trap a modal underneath a navbar.
 */
export function ModalPortal({
  children,
  isOpen = true,
  onClose,
  lockScroll = true,
}: ModalPortalProps) {
  const [mounted, setMounted] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !isOpen) return;

    const prevOverflow = lockScroll ? document.body.style.overflow : "";
    if (lockScroll) {
      document.body.style.overflow = "hidden";
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current?.();
      }
    };
    if (onCloseRef.current) {
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      if (lockScroll) {
        document.body.style.overflow = prevOverflow;
      }
      if (onCloseRef.current) {
        document.removeEventListener("keydown", handleKeyDown);
      }
    };
  }, [mounted, isOpen, lockScroll]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(children, document.body);
}
