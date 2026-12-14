"use client";

import { usePathname } from "next/navigation";
import { resolveServiceHref } from "@/lib/navigation/unified-nav";

/**
 * Resolves a service href so navigation stays inside `/admin/cabinets/[cabinetId]/services/*`
 * when opened from Admin Panel, or `/organization/*` when opened from Organization Area.
 */
export function useServiceHref() {
  const pathname = usePathname();
  return (orgHref: string) => resolveServiceHref(pathname, orgHref);
}
