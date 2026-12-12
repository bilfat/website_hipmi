"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import RolePermissionMatrixPage from "../cabinets/[cabinetId]/permissions/page";

export default function DirectPermissionsPage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <RolePermissionMatrixPage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
