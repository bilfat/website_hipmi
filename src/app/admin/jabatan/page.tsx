"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import PositionsManagementPage from "../cabinets/[cabinetId]/positions/page";

export default function DirectPositionsPage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <PositionsManagementPage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
