"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import ModuleConfigurationPage from "../cabinets/[cabinetId]/modules/page";

export default function DirectModulesPage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <ModuleConfigurationPage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
