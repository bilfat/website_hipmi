"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { buildUnifiedTopNav, buildAdminCabinetTopNav } from "@/lib/navigation/unified-nav";
import { DashboardTopbar } from "@/components/layout/dashboard-topbar";
import { BrandLoader } from "@/components/ui/brand-loader";
import { X, ChevronRight, Shield } from "lucide-react";

const DashboardShellContext = createContext(false);

interface DashboardShellProps {
  children: React.ReactNode;
  currentArea: "personal" | "organization" | "admin" | "workspace";
  hideDesktopSidebar?: boolean;
}

export function DashboardShell({
  children,
  currentArea,
}: DashboardShellProps) {
  const isAlreadyInsideShell = useContext(DashboardShellContext);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { data, currentUser, uiPermissions: permissions, activeCabinet, isLoading } = useAppData();

  useEffect(() => {
    if (isAlreadyInsideShell) return;
    if (!isLoading && !currentUser) {
      const nextTarget = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/masuk${nextTarget}`);
    }
  }, [isAlreadyInsideShell, isLoading, currentUser, pathname, router]);

  // Prevent double shell when legacy pages still wrap <OrganizationShell> inside layout.tsx
  if (isAlreadyInsideShell) {
    return <>{children}</>;
  }

  if (isLoading || !currentUser) {
    return (
      <div className="min-h-dvh bg-[#FCF8F6] text-wine-950 flex flex-col items-center justify-center p-6">
        <BrandLoader
          message={
            isLoading
              ? "Memuat ruang kerja HIPMI CENTRAL..."
              : "Sesi berakhir. Mengalihkan ke halaman masuk..."
          }
        />
      </div>
    );
  }

  const isAdminArea = currentArea === "admin";
  const cabMatch = pathname.match(/^\/admin\/cabinets\/([^/]+)/);
  const activeCab =
    (cabMatch && cabMatch[1] !== "form"
      ? data.cabinets.find((c) => c.id === cabMatch[1])
      : null) || activeCabinet;
  const cabId = activeCab?.id ?? null;

  const mobileNavItems = isAdminArea
    ? cabId
      ? buildAdminCabinetTopNav(cabId)
      : [{ id: "adm-cabinets", label: "Pusat Kabinet", href: "/admin/cabinets" }]
    : buildUnifiedTopNav(permissions);

  return (
    <DashboardShellContext.Provider value={true}>
      <div className="min-h-dvh bg-[#F4EDE8] text-wine-950 flex flex-col antialiased selection:bg-brand-burgundy/20 selection:text-brand-darkWine relative">
        {/* Subtle Aurora Editorial Ambient Background */}
        <div
          className="pointer-events-none fixed inset-0 z-0 opacity-85"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(circle at 88% 8%, rgba(232, 181, 119, 0.16), transparent 36%), radial-gradient(circle at 12% 86%, rgba(90, 23, 34, 0.06), transparent 40%), #F4EDE8",
          }}
        />

        {/* Single Stable CeLOE-Style Horizontal Topbar across Personal, Organization, Workspace & Admin */}
        <DashboardTopbar
          currentArea={currentArea}
          onToggleMobileSidebar={() => setMobileDrawerOpen(true)}
        />

        {/* Mobile Slide-Over Navigation Drawer */}
        <AnimatePresence>
          {mobileDrawerOpen && (
            <div className="fixed inset-0 z-[90] lg:hidden flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-wine-950/60 backdrop-blur-sm"
                onClick={() => setMobileDrawerOpen(false)}
                aria-hidden="true"
              />
              <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
                className="relative w-80 max-w-[85vw] h-full bg-gradient-to-b from-[#3D0F16] via-[#340C12] to-[#26080D] text-white shadow-2xl flex flex-col z-10 overflow-hidden"
              >
                <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5">
                    {isAdminArea ? (
                      <div className="w-8 h-8 rounded-xl bg-white/10 border border-[#E8B577]/45 flex items-center justify-center">
                        <Shield className="w-4 h-4 text-[#F5D6A8]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-xl bg-white p-1 border border-[#E8B577]/45 flex items-center justify-center">
                        <Image
                          src="/assets/assets_logo/logo_hipmi.png"
                          alt="Logo HIPMI"
                          width={24}
                          height={24}
                          className="object-contain"
                        />
                      </div>
                    )}
                    <div>
                      <strong className="font-serif text-xs text-[#F5D6A8] tracking-[0.12em] block">
                        {isAdminArea ? "HIPMI ADMIN" : "HIPMI CENTRAL"}
                      </strong>
                      <span className="text-[10px] text-white/70 block">
                        {isAdminArea ? activeCab?.name || "Administrasi" : permissions.roleBadgeTitle}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-xl flex items-center justify-center text-white/80 hover:text-[#E8B577] hover:bg-white/10 transition-colors"
                    aria-label="Tutup Menu"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                  {mobileNavItems.map((item) => {
                    if (item.children && item.children.length > 0) {
                      return (
                        <div key={item.id} className="space-y-1">
                          <span className="px-3 text-[10px] font-mono uppercase tracking-[0.16em] text-[#E8B577]/75 font-bold block">
                            {item.label}
                          </span>
                          {item.children.map((child) => {
                            const active = pathname === child.href;
                            return (
                              <Link
                                key={child.href + child.label}
                                href={child.href}
                                onClick={() => setMobileDrawerOpen(false)}
                                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors ${
                                  active
                                    ? "bg-[#E8B577]/20 border border-[#E8B577]/40 text-[#FFF6E8] font-semibold"
                                    : "text-white/80 hover:bg-white/10 hover:text-white"
                                }`}
                              >
                                <span>{child.label}</span>
                                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                              </Link>
                            );
                          })}
                        </div>
                      );
                    }

                    const active = item.href ? pathname === item.href : false;
                    return (
                      <Link
                        key={item.id}
                        href={item.href || "/"}
                        onClick={() => setMobileDrawerOpen(false)}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors ${
                          active
                            ? "bg-[#E8B577]/20 border border-[#E8B577]/40 text-[#FFF6E8] font-semibold"
                            : "text-white/85 hover:bg-white/10 hover:text-white font-medium"
                        }`}
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                      </Link>
                    );
                  })}
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Breathable Full-Width Main Content Canvas */}
        <main className="relative z-10 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </DashboardShellContext.Provider>
  );
}
