"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import {
  buildUnifiedTopNav,
  buildAdminCabinetTopNav,
  resolveActiveNavHref,
} from "@/lib/navigation/unified-nav";
import { DashboardTopbar } from "@/components/layout/dashboard-topbar";
import { OfficerAiAssistant } from "@/components/layout/officer-ai-assistant";
import { BrandLoader } from "@/components/ui/brand-loader";
import { X, ChevronDown, ChevronRight, Shield } from "lucide-react";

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
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [openDrawerGroups, setOpenDrawerGroups] = useState<Record<string, boolean>>({});
  const [currentSearch, setCurrentSearch] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const { data, currentUser, uiPermissions: permissions, activeCabinet, isLoading } = useAppData();

  useEffect(() => {
    const syncSearch = () => {
      if (typeof window !== "undefined") {
        setCurrentSearch(window.location.search);
      }
    };
    syncSearch();
    setOpenDrawerGroups({});
    window.addEventListener("popstate", syncSearch);
    return () => window.removeEventListener("popstate", syncSearch);
  }, [pathname]);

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

  const canShowAiAssistant = Boolean(
    permissions.canAccessOrganization ||
      permissions.isPureProjectManager ||
      permissions.isSystemAdmin,
  );

  const activeDrawerHref = resolveActiveNavHref(
    mobileNavItems,
    pathname,
    currentSearch,
    { adminCabinetId: cabId },
  );

  const isDrawerLinkActive = (href: string) => activeDrawerHref === href;

  const toggleDrawerGroup = (groupId: string, currentlyOpen: boolean) => {
    setOpenDrawerGroups((prev) => ({
      ...prev,
      [groupId]: !currentlyOpen,
    }));
  };

  return (
    <DashboardShellContext.Provider value={true}>
      <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-[#F4EDE8] text-wine-950 flex flex-col antialiased selection:bg-brand-burgundy/20 selection:text-brand-darkWine relative">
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
                <div className="px-4 h-14 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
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

                <div className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
                  {mobileNavItems.map((item) => {
                    if (item.children && item.children.length > 0) {
                      const activeChild = item.children.find((ch) =>
                        isDrawerLinkActive(ch.href),
                      );
                      const hasActiveChild = Boolean(activeChild);
                      const isGroupOpen =
                        openDrawerGroups[item.id] ?? hasActiveChild;
                      return (
                        <div key={item.id} className="py-0.5">
                          <button
                            type="button"
                            onClick={() => toggleDrawerGroup(item.id, isGroupOpen)}
                            aria-expanded={isGroupOpen}
                            className={`w-full flex items-center justify-between gap-2 min-h-[42px] px-3 py-2 rounded-lg text-left text-[13px] transition-colors cursor-pointer ${
                              hasActiveChild
                                ? "text-[#FFF6E8] font-semibold bg-white/[0.08]"
                                : isGroupOpen
                                  ? "text-[#F5D6A8] font-semibold hover:bg-white/[0.05]"
                                  : "text-white/85 font-medium hover:bg-white/[0.05] hover:text-white"
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {hasActiveChild && (
                                <span
                                  className="w-1 h-4 rounded-full bg-[#E8B577] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{item.label}</span>
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-[#E8B577] shrink-0 transition-transform duration-200 ${
                                isGroupOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          <AnimatePresence initial={false}>
                            {isGroupOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.16, ease: "easeOut" }}
                                className="overflow-hidden"
                              >
                                <div className="mt-1 ml-4 pl-2.5 border-l border-white/20 space-y-0.5">
                                  {item.children.map((child) => {
                                    const active = isDrawerLinkActive(child.href);
                                    return (
                                      <Link
                                        key={child.href + child.label}
                                        href={child.href}
                                        onClick={() => {
                                          const qIdx = child.href.indexOf("?");
                                          setCurrentSearch(qIdx >= 0 ? child.href.slice(qIdx) : "");
                                          setMobileDrawerOpen(false);
                                        }}
                                        aria-current={active ? "page" : undefined}
                                        className={`flex items-center gap-2 min-h-[40px] px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                                          active
                                            ? "bg-white/[0.12] text-[#F5D6A8] font-semibold"
                                            : "text-white/75 hover:bg-white/[0.06] hover:text-white font-normal"
                                        }`}
                                      >
                                        <span
                                          className={`text-[11px] font-mono leading-none shrink-0 ${
                                            active ? "text-[#E8B577]" : "text-white/40"
                                          }`}
                                          aria-hidden="true"
                                        >
                                          ▸
                                        </span>
                                        <span className="truncate">{child.label}</span>
                                      </Link>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    }

                    const active = item.href ? isDrawerLinkActive(item.href) : false;
                    return (
                      <Link
                        key={item.id}
                        href={item.href || "/"}
                        onClick={() => {
                          const href = item.href || "";
                          const qIdx = href.indexOf("?");
                          setCurrentSearch(qIdx >= 0 ? href.slice(qIdx) : "");
                          setMobileDrawerOpen(false);
                        }}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-2 min-h-[42px] px-3 py-2 rounded-lg text-[13px] transition-colors ${
                          active
                            ? "bg-white/[0.12] text-[#FFF6E8] font-semibold"
                            : "text-white/85 hover:bg-white/[0.06] hover:text-white font-medium"
                        }`}
                      >
                        {active && (
                          <span
                            className="w-1 h-4 rounded-full bg-[#E8B577] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>

                {canShowAiAssistant && (
                  <div className="p-3 border-t border-white/10 bg-[#2C090F]/70 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        setAiAssistantOpen(true);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#E8B577]/40 text-left transition-colors cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-lg bg-[#FFFDFB] p-1 border border-[#E8B577]/45 flex items-center justify-center shrink-0">
                        <Image
                          src="/assets/assest_navbar_dropdown/08-ai-assistant.png"
                          alt=""
                          width={30}
                          height={30}
                          className="w-full h-full object-contain"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="text-xs font-semibold text-[#FFF6E8] block truncate">
                          Asisten AI Pengurus
                        </span>
                        <span className="text-[11px] text-[#E8B577] block truncate">
                          Tanya data &amp; panduan (Baca Saja)
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#E8B577] shrink-0" />
                    </button>
                  </div>
                )}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Breathable Full-Width Main Content Canvas (no z-10 trap so portaled/fixed modals stay above header) */}
        <main className="relative flex-1 w-full min-w-0 max-w-[1680px] mx-auto px-3 py-3.5 sm:px-6 sm:py-6 lg:px-8 xl:px-10 text-xs sm:text-sm overflow-x-clip">
          {children}
        </main>

        {canShowAiAssistant && (
          <OfficerAiAssistant
            open={aiAssistantOpen}
            onOpenChange={setAiAssistantOpen}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            permissions={permissions}
          />
        )}
      </div>
    </DashboardShellContext.Provider>
  );
}
