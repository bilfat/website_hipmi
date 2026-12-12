"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import UserManagementPage from "../cabinets/[cabinetId]/users/page";

export default function DirectUsersPage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <UserManagementPage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
