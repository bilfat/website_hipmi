"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import CabinetStructurePage from "../cabinets/[cabinetId]/structure/page";

export default function DirectStructurePage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <CabinetStructurePage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
