"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { BrandLoader } from "@/components/ui/brand-loader";

/**
 * ADM-07 Canonical Redirect:
 * Master Jabatan Struktural (master_positions) kini terpusat di ADM-05 Tab 2
 * (/admin/cabinets/:cabinetId/structure?tab=positions), terpisah tegas dari
 * Roster Kepanitiaan Proker (WRK-06) yang dikelola Kakom & Pengelola Proker.
 */
export default function AdminPositionsRedirectPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const router = useRouter();

  useEffect(() => {
    router.replace(`/admin/cabinets/${cabinetId}/structure?tab=positions`);
  }, [cabinetId, router]);

  return <BrandLoader message="Mengalihkan ke Master Jabatan Struktural..." />;
}
