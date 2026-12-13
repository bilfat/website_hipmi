"use client";

import { use } from "react";
import { CadreRegistryWorkspace } from "@/components/shared/cadre-registry-workspace";

export default function AdminCabinetCadreRegistryPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  return <CadreRegistryWorkspace mode="admin" cabinetId={cabinetId} />;
}
