"use client";

import { useAppData } from "@/lib/client/app-data";
import { BrandLoader } from "@/components/ui/brand-loader";
import AdminAuditLogPage from "../cabinets/[cabinetId]/audit/page";

export default function DirectAuditPage() {
  const { store } = useAppData();
  const activeCab = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
  if (!activeCab) return <BrandLoader message="Memuat kabinet aktif..." />;
  return <AdminAuditLogPage params={Promise.resolve({ cabinetId: activeCab.id })} />;
}
