"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import CabinetDashboardPage from "../cabinets/[cabinetId]/page";

export default function DirectDashboardPage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <CabinetDashboardPage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
