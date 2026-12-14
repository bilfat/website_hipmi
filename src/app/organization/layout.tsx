"use client";

import { usePathname } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { useAppData } from "@/lib/client/app-data";

export default function OrganizationAreaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { uiPermissions } = useAppData();

  const isPureAdminViewingSpecialService =
    uiPermissions.isSystemAdmin &&
    !uiPermissions.canAccessOrganization &&
    !uiPermissions.isPureProjectManager &&
    (pathname.startsWith("/organization/cms") ||
      pathname.startsWith("/organization/directory"));

  return (
    <DashboardShell
      currentArea={isPureAdminViewingSpecialService ? "admin" : "organization"}
    >
      {children}
    </DashboardShell>
  );
}
