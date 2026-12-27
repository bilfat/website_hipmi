"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  buildUnifiedTopNav,
  buildAdminCabinetTopNav,
  resolveActiveNavHref,
  TopNavItem,
} from "@/lib/navigation/unified-nav";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  User,
  Award,
  Compass,
  Calendar,
  SlidersHorizontal,
  Shield,
  Bell,
  ChevronDown,
  ExternalLink,
  LogOut,
  Sparkles,
  Menu,
  ArrowRight,
  MailCheck,
  Inbox,
  Clock,
  ArrowLeft,
  Wallet,
} from "lucide-react";

interface DashboardTopbarProps {
  currentArea: "personal" | "organization" | "admin" | "workspace";
  onToggleMobileSidebar?: () => void;
}

interface RecentEntry {
  label: string;
  href: string;
  tag: string;
}

const RECENT_STORAGE_KEY = "hipmi-central:recent-pages:v1";

interface NavIndicatorState {
  left: number;
  width: number;
  visible: boolean;
  animate: boolean;
}

const lastNavIndicatorByTrack = new Map<string, { left: number; width: number }>();

/**
 * Computes and animates an underline strictly along the horizontal X axis inside `<nav>`
 * (`translate3d(left, 0, 0)` locked at `bottom: 0`). Never measures or animates Y viewport coordinates,
 * so scrolling down before navigating never causes the indicator to float/fly vertically.
 */
function useSlidingNavIndicator(
  trackKey: string,
  navRef: React.RefObject<HTMLElement | null>,
  activeItemId: string | null,
  layoutDepsKey: string,
): NavIndicatorState {
  const [indicator, setIndicator] = useState<NavIndicatorState>(() => {
    const prev = lastNavIndicatorByTrack.get(trackKey);
    if (prev && activeItemId) {
      return { left: prev.left, width: prev.width, visible: true, animate: false };
    }
    return { left: 0, width: 0, visible: false, animate: false };
  });
  const hasMeasuredRef = useRef(false);

  const measure = useCallback(
    (allowAnimate: boolean) => {
      const navEl = navRef.current;
      if (!navEl || !activeItemId) {
        setIndicator((curr) => (curr.visible ? { ...curr, visible: false } : curr));
        return;
      }
      const targetEl = navEl.querySelector<HTMLElement>(
        `[data-nav-id="${CSS.escape(activeItemId)}"]`,
      );
      if (!targetEl) {
        setIndicator((curr) => (curr.visible ? { ...curr, visible: false } : curr));
        return;
      }
      const navRect = navEl.getBoundingClientRect();
      const itemRect = targetEl.getBoundingClientRect();
      if (itemRect.width <= 0 || navRect.width <= 0) {
        return;
      }
      const insetX = Math.min(10, Math.max(4, Math.floor(itemRect.width * 0.12)));
      const nextLeft = Math.round((itemRect.left - navRect.left + insetX) * 10) / 10;
      const nextWidth = Math.max(16, Math.round((itemRect.width - insetX * 2) * 10) / 10);

      lastNavIndicatorByTrack.set(trackKey, { left: nextLeft, width: nextWidth });
      setIndicator({
        left: nextLeft,
        width: nextWidth,
        visible: true,
        animate: allowAnimate,
      });
    },
    [navRef, activeItemId, trackKey],
  );

  useLayoutEffect(() => {
    if (!activeItemId) {
      setIndicator((curr) => (curr.visible ? { ...curr, visible: false } : curr));
      return;
    }

    const hadCached = lastNavIndicatorByTrack.has(trackKey);
    if (!hasMeasuredRef.current) {
      hasMeasuredRef.current = true;
      if (hadCached) {
        const raf = requestAnimationFrame(() => measure(true));
        return () => cancelAnimationFrame(raf);
      }
      measure(false);
      return;
    }

    measure(true);
  }, [activeItemId, layoutDepsKey, trackKey, measure]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      measure(false);
    });
    observer.observe(navEl);
    return () => observer.disconnect();
  }, [navRef, measure]);

  return indicator;
}

export function DashboardTopbar({
  currentArea,
  onToggleMobileSidebar,
}: DashboardTopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, store, currentUser, uiPermissions: permissions, markNotificationsRead, clearAppDataCaches, refresh } = useAppData();

  const isAdminArea = currentArea === "admin";
  const navItems = buildUnifiedTopNav(permissions);

  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [cabMenuOpen, setCabMenuOpen] = useState(false);
  const [recentMenuOpen, setRecentMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [recentPages, setRecentPages] = useState<RecentEntry[]>([]);
  const [currentSearch, setCurrentSearch] = useState("");

  useEffect(() => {
    const syncSearch = () => {
      if (typeof window !== "undefined") {
        setCurrentSearch(window.location.search);
      }
    };
    syncSearch();
    window.addEventListener("popstate", syncSearch);
    return () => window.removeEventListener("popstate", syncSearch);
  }, [pathname]);

  const handleHrefClickSearchSync = (href?: string) => {
    if (!href) return;
    const idx = href.indexOf("?");
    setCurrentSearch(idx >= 0 ? href.slice(idx) : "");
  };

  const navRef = useRef<HTMLDivElement>(null);
  const adminNavRef = useRef<HTMLDivElement>(null);
  const cabRef = useRef<HTMLDivElement>(null);
  const recentRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Close menus on outside click or Escape
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (navRef.current && !navRef.current.contains(target)) {
        setOpenDropdownId(null);
      }
      if (adminNavRef.current && !adminNavRef.current.contains(target)) {
        setOpenDropdownId(null);
      }
      if (cabRef.current && !cabRef.current.contains(target)) {
        setCabMenuOpen(false);
      }
      if (recentRef.current && !recentRef.current.contains(target)) {
        setRecentMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifMenuOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDropdownId(null);
        setCabMenuOpen(false);
        setRecentMenuOpen(false);
        setNotifMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  // Track Recent Pages (CeLOE LMS "Recent v" feature)
  useEffect(() => {
    if (typeof window === "undefined" || isAdminArea) return;

    let label = "";
    let tag = "Halaman";

    const projMatch = pathname.match(/^\/workspace\/projects\/([^/]+)/);
    const unitMatch = pathname.match(/^\/workspace\/(?!projects\/)([^/]+)/);

    if (projMatch) {
      const p = store.projects.find((pr) => pr.id === projMatch[1]);
      label = p ? p.name : "Workspace Proker";
      tag = "Proker";
    } else if (unitMatch) {
      const f = store.fields.find((fi) => fi.id === unitMatch[1]);
      const c = store.compartments.find((co) => co.id === unitMatch[1]);
      label = f ? f.name : c ? c.name : "Workspace Unit";
      tag = f ? "Bidang" : "Kompartemen";
    } else if (pathname === "/organization/correspondence") {
      label = "Persuratan & Ditmawa";
      tag = "Surat";
    } else if (pathname === "/organization/finance") {
      label = "Buku Kas Kabinet";
      tag = "Keuangan";
    } else if (pathname === "/organization/finance/kas") {
      label = "Kas Pengurus (Bendum)";
      tag = "Kas";
    } else if (pathname === "/personal/kas") {
      label = "Uang Kas Pengurus";
      tag = "Kas";
    } else if (pathname === "/organization/finance/revenue") {
      label = "Audit Tiket Event";
      tag = "Keuangan";
    } else if (pathname === "/organization/finance/medpart") {
      label = "Audit Medpart Berbayar";
      tag = "Keuangan";
    } else if (pathname.startsWith("/organization/finance/units")) {
      label = "Keuangan Unit & Proker";
      tag = "Keuangan";
    } else if (pathname === "/organization/finance/reports") {
      label = "Laporan Keuangan";
      tag = "Keuangan";
    } else if (pathname === "/organization/calendar") {
      label = "Kalender Organisasi";
      tag = "Kalender";
    } else if (pathname === "/organization/events") {
      label = "Agenda & Event";
      tag = "Event";
    } else if (pathname === "/organization/directory/companies") {
      label = "Direktori Sponsor & Mitra";
      tag = "Mitra";
    } else if (pathname === "/organization/directory/cadres") {
      label = "Database Kader";
      tag = "Kader";
    } else if (pathname === "/organization/documents") {
      label = "Dokumen & LPJ";
      tag = "Dokumen";
    } else if (pathname === "/organization/staff") {
      label = "Staff Kompartemen";
      tag = "Unit";
    }

    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed: RecentEntry[] = raw ? JSON.parse(raw) : [];
      if (label) {
        const next = [
          { label, href: pathname, tag },
          ...parsed.filter((item) => item.href !== pathname),
        ].slice(0, 6);
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
        setRecentPages(next);
      } else {
        setRecentPages(parsed);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [pathname, isAdminArea, store.projects, store.fields, store.compartments]);

  const userNotifications = currentUser
    ? store.notifications.filter((n) => !n.user_id || n.user_id === currentUser.id)
    : [];
  const unreadNotifications = userNotifications.filter((n) => !n.read);
  const unreadNotificationsCount = unreadNotifications.length;
  const previewNotifications =
    unreadNotifications.length > 0
      ? unreadNotifications.slice(0, 4)
      : userNotifications.slice(0, 4);

  const handleMarkSingleRead = (notifId: string, sourceRoute?: string) => {
    void markNotificationsRead([notifId]);
    setNotifMenuOpen(false);
    if (sourceRoute) router.push(sourceRoute);
  };

  const handleMarkAllRead = () => {
    void markNotificationsRead();
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // Proceed to clear client state even if session already expired
    }
    setProfileMenuOpen(false);
    clearAppDataCaches();
    await refresh();
    router.push("/masuk");
  };

  const activeTopHref = resolveActiveNavHref(navItems, pathname, currentSearch);
  const isRouteActive = (href: string) => activeTopHref === href;

  const isNavItemActive = (item: TopNavItem) => {
    if (item.href) return isRouteActive(item.href);
    if (item.children) {
      return item.children.some((ch) => isRouteActive(ch.href));
    }
    return false;
  };

  const isCabinetCenter =
    isAdminArea &&
    (pathname === "/admin" ||
      pathname === "/admin/cabinets" ||
      pathname === "/admin/kabinet");
  const adminCabMatch = pathname.match(/^\/admin\/cabinets\/([^/]+)/);
  const adminActiveCab = isAdminArea
    ? (adminCabMatch && adminCabMatch[1] !== "form"
        ? store.cabinets.find((c) => c.id === adminCabMatch[1])
        : null) ||
      store.cabinets.find((c) => c.status === "active") ||
      store.cabinets[0]
    : null;
  const adminCabId = adminActiveCab?.id || "";
  const adminNavItems = isAdminArea && adminCabId ? buildAdminCabinetTopNav(adminCabId) : [];
  const activeAdminHref =
    isAdminArea && adminCabId
      ? resolveActiveNavHref(adminNavItems, pathname, currentSearch, {
          adminCabinetId: adminCabId,
        })
      : null;
  const isAdminRouteActive = (href: string) => activeAdminHref === href;

  const activeUnifiedNavId = !isAdminArea
    ? (navItems.find((item) => isNavItemActive(item))?.id ?? null)
    : null;
  const activeAdminNavId =
    isAdminArea && !isCabinetCenter
      ? (adminNavItems.find((item) =>
          item.href
            ? isAdminRouteActive(item.href)
            : (item.children || []).some((ch) => isAdminRouteActive(ch.href)),
        )?.id ?? null)
      : null;

  const unifiedIndicator = useSlidingNavIndicator(
    "unified",
    navRef,
    activeUnifiedNavId,
    navItems.map((i) => i.id).join("|"),
  );
  const adminIndicator = useSlidingNavIndicator(
    "admin",
    adminNavRef,
    activeAdminNavId,
    adminNavItems.map((i) => i.id).join("|"),
  );

  const fallbackRecent: RecentEntry[] = permissions.assignedWorkspaces.slice(0, 4).map((w) => ({
    label: w.name,
    href: w.href,
    tag: w.type === "field" ? "Bidang" : w.type === "compartment" ? "Unit" : "Proker",
  }));
  const displayRecent = recentPages.length > 0 ? recentPages : fallbackRecent;

  const homeDashboardHref = permissions.isPureProjectManager
    ? permissions.primaryWorkspaceHref || "/personal/dashboard"
    : permissions.canAccessOrganization
      ? "/organization/dashboard"
      : "/personal/dashboard";

  // ==================== ADMIN PANEL CeLOE-STYLE TOPBAR ====================
  if (isAdminArea) {
    const activeCab = adminActiveCab;
    const cabId = adminCabId;

    const getCompactAdminLabel = (item: TopNavItem) => {
      return <span>{item.label}</span>;
    };

    return (
      <header className="bg-[#FFFDFB] lg:bg-[#FFFDFB]/95 border-b border-[#E9E1DC] sticky top-0 z-30 lg:backdrop-blur-xl shadow-[0_2px_16px_rgba(61,15,22,0.04)]">
        <div className="w-full px-3 sm:px-6 lg:px-8 xl:px-10 h-14 lg:h-[68px] flex items-center justify-between gap-2.5">
          {/* Left: Hamburger (Mobile) + Brand/Cabinet Switcher + Compact Dropdown Admin Nav */}
          <div className="flex items-center gap-2 sm:gap-3 xl:gap-4 min-w-0 flex-1">
            {!isCabinetCenter && (
              <button
                type="button"
                onClick={onToggleMobileSidebar}
                className="min-h-[44px] min-w-[44px] -ml-1.5 rounded-xl text-wine-950 hover:text-brand-burgundy hover:bg-[#FCF8F6] lg:hidden transition-colors flex items-center justify-center shrink-0"
                aria-label="Buka Menu Admin"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <Link href="/admin/cabinets" className="flex items-center gap-2 shrink-0 group min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 relative rounded-xl overflow-hidden border border-[#E8B577]/50 bg-brand-darkWine p-1 flex items-center justify-center shadow-sm shrink-0">
                <Shield className="w-4 h-4 text-[#F5D6A8]" />
              </div>
              <div className={`flex-col min-w-0 ${!isCabinetCenter ? "hidden sm:flex" : "flex"}`}>
                <span className="font-serif font-bold text-xs sm:text-sm text-brand-darkWine tracking-tight leading-none whitespace-nowrap">
                  HIPMI ADMIN
                </span>
                <span className="hidden sm:block text-[10px] font-mono font-bold text-[#8C563E] uppercase tracking-wider mt-0.5 whitespace-nowrap">
                  {isCabinetCenter ? "Pusat Kabinet" : "Panel Admin"}
                </span>
              </div>
            </Link>

            {/* Cabinet Switcher Pill (Active when inside a cabinet) */}
            {!isCabinetCenter && (
              <div ref={cabRef} className="relative min-w-0 flex-1 sm:flex-initial sm:max-w-[185px] xl:max-w-[215px]">
                <button
                  type="button"
                  onClick={() => {
                    setCabMenuOpen((p) => !p);
                    setOpenDropdownId(null);
                  }}
                  title={activeCab?.name || "Pilih Kabinet"}
                  className="min-h-[44px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FBF7F4] border border-[#E2D7D0] hover:border-brand-burgundy/45 text-xs font-semibold text-wine-950 inline-flex items-center justify-between gap-1.5 w-full min-w-0 transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${activeCab?.status === "active" ? "bg-emerald-500" : "bg-neutral-400"
                        }`}
                    />
                    <span className="truncate">{activeCab?.name || "Kabinet"}</span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6B6260] shrink-0" />
                </button>

                <AnimatePresence>
                  {cabMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute left-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] p-2 rounded-2xl bg-[#FFFDFB] border border-[#E9E1DC] shadow-2xl z-50 space-y-1"
                    >
                      <span className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#AF7D66] font-bold block">
                        Pilih Kabinet
                      </span>
                      {store.cabinets.map((cab) => {
                        const cabSelected = cab.id === cabId;
                        return (
                          <Link
                            key={cab.id}
                            href={`/admin/cabinets/${cab.id}`}
                            onClick={() => setCabMenuOpen(false)}
                            aria-current={cabSelected ? "page" : undefined}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors border ${cabSelected
                              ? "bg-brand-burgundy/10 text-brand-burgundy font-semibold border-brand-burgundy/25"
                              : "text-wine-950 hover:bg-[#FCF8F6] border-transparent"
                              }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-4 rounded-full shrink-0 ${cabSelected ? "bg-brand-burgundy opacity-100" : "opacity-0"}`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{cab.name}</span>
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              {cabSelected && (
                                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                                  Dipilih
                                </span>
                              )}
                              <span
                                className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-full shrink-0 ${cab.status === "active"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-neutral-100 text-neutral-600"
                                  }`}
                              >
                                {cab.status === "active" ? "Aktif" : "Arsip"}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                      <div className="border-t border-[#E9E1DC] pt-1 mt-1">
                        <Link
                          href="/admin/cabinets"
                          onClick={() => setCabMenuOpen(false)}
                          className="block px-3 py-2 rounded-xl text-xs font-semibold text-brand-burgundy hover:bg-[#FCF8F6]"
                        >
                          ← Semua Kabinet (Pusat Kabinet)
                        </Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Desktop 6 Admin Links (ONLY shown after selecting a cabinet per front_end.md!) */}
            {!isCabinetCenter && (
              <>
                <span className="hidden lg:block h-5 w-px bg-[#E9E1DC] shrink-0" aria-hidden="true" />
                <nav
                  ref={adminNavRef}
                  className="hidden lg:flex items-center gap-1 xl:gap-2 h-[68px] shrink-0 relative"
                  aria-label="Navigasi Admin Kabinet"
                >
                  {adminNavItems.map((item) => {
                    const active = item.href
                      ? isAdminRouteActive(item.href)
                      : (item.children || []).some((ch) => isAdminRouteActive(ch.href));
                    const isOpen = openDropdownId === item.id;

                    if (item.children && item.children.length > 0) {
                      return (
                        <div key={item.id} data-nav-id={item.id} className="relative h-full flex items-center">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdownId((prev) => (prev === item.id ? null : item.id));
                              setCabMenuOpen(false);
                            }}
                            className={`relative h-full px-3 xl:px-3.5 text-[13px] xl:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${active || isOpen
                              ? "text-brand-burgundy"
                              : "text-neutral-dark hover:text-wine-950"
                              }`}
                          >
                            {active && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {getCompactAdminLabel(item)}
                            <ChevronDown
                              className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? "rotate-180 text-brand-burgundy" : "text-[#6B6260]"
                                }`}
                            />
                          </button>
                          <AnimatePresence>
                            {isOpen && (
                              <motion.div
                                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                                transition={{ duration: 0.15 }}
                                className={`absolute ${item.id === "adm-system" ? "right-0" : "left-0"} top-full mt-1 w-80 max-h-[75vh] overflow-y-auto p-2 rounded-2xl bg-[#FFFDFB] border border-[#E9E1DC] shadow-2xl z-50 space-y-1`}
                              >
                                {item.children.map((ch) => {
                                  const childActive = isAdminRouteActive(ch.href);
                                  return (
                                    <Link
                                      key={ch.href + ch.label}
                                      href={ch.href}
                                      onClick={() => {
                                        handleHrefClickSearchSync(ch.href);
                                        setOpenDropdownId(null);
                                      }}
                                      aria-current={childActive ? "page" : undefined}
                                      className={`flex items-start justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${childActive
                                        ? "bg-brand-burgundy/10 text-brand-burgundy border-brand-burgundy/25"
                                        : "text-wine-950 hover:bg-[#FCF8F6] border-transparent"
                                        }`}
                                    >
                                      <span className="flex items-start gap-2.5 min-w-0">
                                        <span
                                          className={`w-1.5 h-5 rounded-full shrink-0 mt-0.5 transition-opacity ${childActive ? "bg-brand-burgundy opacity-100" : "opacity-0"}`}
                                          aria-hidden="true"
                                        />
                                        <span className="min-w-0">
                                          <span className={`text-sm block ${childActive ? "font-bold" : "font-semibold"}`}>
                                            {ch.label}
                                          </span>
                                          {ch.description && (
                                            <span className="text-xs text-neutral-dark block mt-0.5">
                                              {ch.description}
                                            </span>
                                          )}
                                        </span>
                                      </span>
                                      {childActive && (
                                        <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white shrink-0 mt-0.5">
                                          Aktif
                                        </span>
                                      )}
                                    </Link>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.id}
                        data-nav-id={item.id}
                        href={item.href || "/admin/cabinets"}
                        onClick={() => {
                          handleHrefClickSearchSync(item.href);
                          setOpenDropdownId(null);
                        }}
                        className={`relative h-full px-3 xl:px-3.5 text-[13px] xl:text-sm font-semibold inline-flex items-center transition-colors whitespace-nowrap ${active
                          ? "text-brand-burgundy"
                          : "text-neutral-dark hover:text-wine-950"
                          }`}
                      >
                        {getCompactAdminLabel(item)}
                      </Link>
                    );
                  })}
                  <span
                    aria-hidden="true"
                    style={{
                      width: `${adminIndicator.width}px`,
                      transform: `translate3d(${adminIndicator.left}px, 0, 0)`,
                      opacity: adminIndicator.visible ? 1 : 0,
                    }}
                    className={`pointer-events-none absolute left-0 bottom-0 h-[3px] rounded-t-full bg-brand-burgundy ${
                      adminIndicator.animate
                        ? "transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        : "transition-opacity duration-150"
                    }`}
                  />
                </nav>
              </>
            )}
          </div>

          {/* Right: Global Users Shortcut (if Cabinet Center) + Back to Dashboard */}
          <div className="flex items-center gap-2 shrink-0">
            {isCabinetCenter && cabId && (
              <>
                <Link
                  href={`/admin/cabinets/${cabId}/users`}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy transition-colors whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 text-brand-burgundy" />
                  <span>Pengguna</span>
                </Link>
                <Link
                  href={`/admin/cabinets/${cabId}/cadres`}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-950 hover:text-brand-burgundy transition-colors whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5 text-brand-burgundy" />
                  <span>Database Kader</span>
                </Link>
              </>
            )}

            <Link
              href={homeDashboardHref}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0"
              aria-label="Kembali ke Dashboard"
              title="Kembali ke Dashboard"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
          </div>
        </div>
      </header>
    );
  }

  // ==================== UNIFIED CeLOE LMS x HIPMI EDITORIAL TOPBAR (OPSI A) ====================
  return (
    <header className="bg-[#FFFDFB] lg:bg-[#FFFDFB]/95 border-b border-[#E9E1DC] sticky top-0 z-30 lg:backdrop-blur-xl shadow-[0_2px_16px_rgba(61,15,22,0.04)]">
      <div className="w-full px-3 sm:px-6 lg:px-6 xl:px-10 h-14 lg:h-[68px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Hamburger (Mobile) + Brand Logo + Direct Explicit Topbar Nav */}
        <div className="flex items-center gap-2 sm:gap-3 lg:gap-2 xl:gap-3 2xl:gap-5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className="min-h-[44px] min-w-[44px] -ml-1.5 rounded-xl text-wine-950 hover:text-brand-burgundy hover:bg-[#FCF8F6] lg:hidden transition-colors flex items-center justify-center shrink-0 active:scale-95"
            aria-label="Buka Menu Navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Brand Logo */}
          <Link href={homeDashboardHref} className="flex items-center gap-2 sm:gap-2.5 shrink-0 group">
            <div className="w-8 h-8 sm:w-9 sm:h-9 relative rounded-xl overflow-hidden border border-[#E8B577]/50 bg-white p-1 flex items-center justify-center shadow-sm shrink-0 group-hover:scale-105 transition-transform">
              <Image
                src="/assets/assets_logo/logo_hipmi.png"
                alt="HIPMI Telkom"
                width={28}
                height={28}
                className="object-contain"
              />
            </div>
            <div className="flex flex-col min-w-0 lg:hidden min-[1380px]:flex">
              <span className="font-serif font-bold text-sm sm:text-base text-brand-darkWine tracking-tight leading-none whitespace-nowrap">
                HIPMI CENTRAL
              </span>
              <span className="text-[11px] font-medium text-[#8C563E] leading-tight mt-0.5 truncate max-w-[120px] sm:max-w-[160px] min-[1380px]:max-w-[155px]">
                {permissions.roleBadgeTitle}
              </span>
            </div>
          </Link>

          {/* Divider */}
          <span className="hidden min-[1380px]:block h-6 w-px bg-[#E9E1DC] shrink-0" aria-hidden="true" />

          {/* Desktop 100% Stable Horizontal Navigation */}
          <nav
            ref={navRef}
            className="hidden lg:flex items-center gap-0.5 2xl:gap-1 h-[68px] relative"
            aria-label="Navigasi Utama"
          >
            {navItems.map((item) => {
              const active = isNavItemActive(item);
              const isOpen = openDropdownId === item.id;

              if (item.children && item.children.length > 0) {
                return (
                  <div key={item.id} data-nav-id={item.id} className="relative h-full flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDropdownId((prev) => (prev === item.id ? null : item.id));
                        setRecentMenuOpen(false);
                        setNotifMenuOpen(false);
                        setProfileMenuOpen(false);
                      }}
                      className={`relative h-full px-1.5 xl:px-2 2xl:px-3 text-[11px] xl:text-[12px] 2xl:text-[13px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${active || isOpen
                        ? "text-brand-burgundy"
                        : "text-neutral-dark hover:text-wine-950"
                        }`}
                    >
                      {active && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>{item.label}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? "rotate-180 text-brand-burgundy" : "text-[#6B6260]"
                          }`}
                      />
                    </button>

                    <AnimatePresence>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.98 }}
                          transition={{ duration: 0.15, ease: "easeOut" }}
                          className="absolute left-0 top-full mt-1 w-72 p-2 rounded-2xl bg-[#FFFDFB] border border-[#E9E1DC] shadow-[0_20px_50px_rgba(61,15,22,0.14)] z-50 space-y-1"
                        >
                          {item.children.map((child) => {
                            const childActive = isRouteActive(child.href);
                            return (
                              <Link
                                key={child.href + child.label}
                                href={child.href}
                                onClick={() => {
                                  handleHrefClickSearchSync(child.href);
                                  setOpenDropdownId(null);
                                }}
                                aria-current={childActive ? "page" : undefined}
                                className={`flex items-start justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${childActive
                                  ? "bg-brand-burgundy/10 text-brand-burgundy border-brand-burgundy/25"
                                  : "text-wine-950 hover:bg-[#FCF8F6] border-transparent"
                                  }`}
                              >
                                <span className="flex items-start gap-2.5 min-w-0">
                                  <span
                                    className={`w-1.5 h-5 rounded-full shrink-0 mt-0.5 transition-opacity ${childActive ? "bg-brand-burgundy opacity-100" : "opacity-0"}`}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    <span className={`text-sm block leading-snug ${childActive ? "font-bold" : "font-semibold"}`}>
                                      {child.label}
                                    </span>
                                    {child.description && (
                                      <span className="text-xs text-neutral-dark block mt-0.5 leading-snug">
                                        {child.description}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                {childActive && (
                                  <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white shrink-0 mt-0.5">
                                    Aktif
                                  </span>
                                )}
                              </Link>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              }

              return (
                <Link
                  key={item.id}
                  data-nav-id={item.id}
                  href={item.href || "/"}
                  onClick={() => {
                    handleHrefClickSearchSync(item.href);
                    setOpenDropdownId(null);
                  }}
                  className={`relative h-full px-1.5 xl:px-2 2xl:px-3 text-[11px] xl:text-[12px] 2xl:text-[13px] font-semibold inline-flex items-center transition-colors whitespace-nowrap ${active
                    ? "text-brand-burgundy"
                    : "text-neutral-dark hover:text-wine-950"
                    }`}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <span
              aria-hidden="true"
              style={{
                width: `${unifiedIndicator.width}px`,
                transform: `translate3d(${unifiedIndicator.left}px, 0, 0)`,
                opacity: unifiedIndicator.visible ? 1 : 0,
              }}
              className={`pointer-events-none absolute left-0 bottom-0 h-[3px] rounded-t-full bg-brand-burgundy ${
                unifiedIndicator.animate
                  ? "transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  : "transition-opacity duration-150"
              }`}
            />
          </nav>
        </div>

        {/* Right: Admin Shortcut (if system_admin), Recent Dropdown (CeLOE), Bell, Avatar */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {permissions.canAccessAdmin && (
            <Link
              href="/admin/cabinets"
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] min-w-[42px] sm:min-h-[38px] sm:min-w-0 sm:px-3 py-1.5 rounded-full bg-brand-darkWine hover:bg-brand-burgundy text-[#F5D6A8] text-xs font-semibold shadow-xs transition-colors shrink-0"
              title="Buka Admin Panel Sistem"
              aria-label="Buka Admin Panel Sistem"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          {/* CeLOE-Style "Recent" Dropdown */}
          {displayRecent.length > 0 && (
            <div ref={recentRef} className="relative hidden sm:block lg:hidden xl:block">
              <button
                type="button"
                onClick={() => {
                  setRecentMenuOpen((prev) => !prev);
                  setOpenDropdownId(null);
                  setNotifMenuOpen(false);
                  setProfileMenuOpen(false);
                }}
                className={`px-2.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1 transition-colors ${recentMenuOpen
                  ? "bg-brand-burgundy/10 text-brand-burgundy"
                  : "text-neutral-dark hover:text-wine-950 hover:bg-[#FAF6F3]"
                  }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span className="hidden md:inline xl:hidden min-[1380px]:inline">Recent</span>
                <ChevronDown className="w-3 h-3 text-[#6B6260]" />
              </button>

              <AnimatePresence>
                {recentMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-full mt-2 w-72 p-2 rounded-2xl bg-[#FFFDFB] border border-[#E9E1DC] shadow-[0_20px_50px_rgba(61,15,22,0.14)] z-50"
                  >
                    <div className="px-3 py-2 border-b border-[#E9E1DC] mb-1">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#8C563E]">
                        Terakhir Dibuka
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      {displayRecent.map((rec) => (
                        <Link
                          key={rec.href}
                          href={rec.href}
                          onClick={() => setRecentMenuOpen(false)}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-[#FCF8F6] transition-colors text-xs"
                        >
                          <span className="font-medium text-wine-950 truncate">{rec.label}</span>
                          <span className="text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy shrink-0">
                            {rec.tag}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Notification Bell Dropdown */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifMenuOpen((prev) => !prev);
                setOpenDropdownId(null);
                setRecentMenuOpen(false);
                setProfileMenuOpen(false);
              }}
              className={`relative min-h-[42px] min-w-[42px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-full transition-colors ${notifMenuOpen
                ? "bg-brand-burgundy/10 text-brand-burgundy"
                : "hover:bg-[#FAF6F3] text-neutral-dark hover:text-brand-burgundy"
                }`}
              title="Notifikasi"
              aria-label="Notifikasi"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-burgundy text-white font-mono text-[9px] font-bold flex items-center justify-center shadow">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-[310px] max-w-[calc(100vw-2rem)] sm:w-[360px] rounded-2xl bg-[#FFFDFB] border border-[#E9E1DC] shadow-[0_20px_54px_rgba(61,15,22,0.16)] overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-[#E9E1DC] bg-[#FCF8F6] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-sm font-bold text-wine-950">
                        Notifikasi Terbaru
                      </span>
                      {unreadNotificationsCount > 0 && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                          {unreadNotificationsCount} baru
                        </span>
                      )}
                    </div>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
                      >
                        <MailCheck className="w-3 h-3" />
                        <span>Tandai dibaca</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-[300px] overflow-y-auto divide-y divide-[#E9E1DC]/70">
                    {previewNotifications.length > 0 ? (
                      previewNotifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleMarkSingleRead(item.id, item.source_route)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#FCF8F6] transition-colors flex items-start gap-3 ${!item.read ? "bg-brand-burgundy/[0.03]" : ""
                            }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${!item.read
                              ? "bg-brand-burgundy text-white shadow-sm"
                              : "bg-[#FAF6F3] text-[#6B6260] border border-[#E2D7D0]"
                              }`}
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <strong className="text-xs font-semibold text-wine-950 block line-clamp-1">
                              {item.title}
                            </strong>
                            <p className="text-[11px] text-neutral-dark line-clamp-2 leading-snug">
                              {item.message}
                            </p>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-8 text-center space-y-2">
                        <Inbox className="w-8 h-8 text-neutral-300 mx-auto" />
                        <p className="text-xs text-neutral-dark">Belum ada notifikasi baru.</p>
                      </div>
                    )}
                  </div>

                  <div className="p-2.5 border-t border-[#E9E1DC] bg-[#FCF8F6]">
                    <Link
                      href="/personal/notifikasi"
                      onClick={() => setNotifMenuOpen(false)}
                      className="w-full py-2 px-3 rounded-xl bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 hover:text-brand-burgundy text-wine-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>Lihat Semua Notifikasi</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="h-5 w-px bg-[#E9E1DC] hidden sm:block" aria-hidden="true" />

          {/* CeLOE-Style Avatar Dropdown (Houses ALL Personal Features Smoothly!) */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen((prev) => !prev);
                setOpenDropdownId(null);
                setRecentMenuOpen(false);
                setNotifMenuOpen(false);
              }}
              className="flex items-center gap-1.5 p-1 pr-2 rounded-full hover:bg-[#FCF8F6] border border-transparent hover:border-[#E9E1DC] transition-colors"
              aria-label="Menu Akun & Personal"
            >
              <UserAvatar
                src={currentUser?.avatar_url}
                name={currentUser?.name}
                className="w-8 h-8 rounded-full"
              />
              <ChevronDown className="w-3.5 h-3.5 text-[#6B6260]" />
            </button>

            <AnimatePresence>
              {profileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] p-2 rounded-2xl bg-[#FFFDFB] border border-[#E9E1DC] shadow-[0_20px_54px_rgba(61,15,22,0.16)] z-50"
                >
                  {/* Identity & Active Role Scope */}
                  <div className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] mb-1.5 space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        src={currentUser?.avatar_url}
                        name={currentUser?.name}
                        className="w-10 h-10 rounded-full"
                        textClassName="text-sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-wine-950 truncate">{currentUser?.name || "Pengguna"}</p>
                        <p className="text-[11px] text-neutral-dark truncate">{currentUser?.email || ""}</p>
                      </div>
                    </div>
                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-burgundy text-[#F5D6A8] font-semibold">
                        {permissions.roleBadgeTitle}
                      </span>
                      <span className="text-[10px] font-mono text-[#6B6260]">
                        {permissions.roleScopeSubtitle}
                      </span>
                    </div>
                    {data.duesSummary && (() => {
                      const dues = data.duesSummary;
                      const pct =
                        dues.annual_target > 0
                          ? Math.min(100, Math.round((dues.paid_total / dues.annual_target) * 100))
                          : 0;
                      return (
                        <Link
                          href="/personal/kas"
                          onClick={() => setProfileMenuOpen(false)}
                          className="mt-2 block p-2 rounded-lg bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 transition-colors space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-wine-950 inline-flex items-center gap-1">
                              <Wallet className="w-3 h-3 text-brand-burgundy" />
                              <span>Kas Pengurus</span>
                            </span>
                            <span className="font-mono font-bold text-brand-burgundy tabular-nums">
                              Rp {dues.paid_total.toLocaleString("id-ID")} / {dues.annual_target.toLocaleString("id-ID")}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#EFE7E1] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-brand-burgundy transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-[#5E524E]">
                            <span>
                              {dues.approved_terms_count}/{dues.total_terms_count} termin lunas
                            </span>
                            {dues.rejected_count > 0 ? (
                              <span className="font-semibold text-rose-700">Upload ulang</span>
                            ) : dues.pending_review_count > 0 ? (
                              <span className="font-semibold text-amber-700">Menunggu ACC</span>
                            ) : (
                              <span className="font-semibold text-brand-burgundy">Bayar / Detail →</span>
                            )}
                          </div>
                        </Link>
                      );
                    })()}
                  </div>

                  {/* Personal Items (Exact CeLOE Screenshot 5 Flow with Active Menu Indicator) */}
                  <div className="space-y-0.5 text-xs">
                    {(
                      [
                        {
                          href: "/personal/profil",
                          label: "Profil Saya",
                          icon: User,
                          active: pathname.startsWith("/personal/profil"),
                          visible: true,
                        },
                        {
                          href: "/personal/keanggotaan",
                          label: "Keanggotaan & e-KTA",
                          icon: Award,
                          active: pathname.startsWith("/personal/keanggotaan"),
                          visible: permissions.canAccessKeanggotaan,
                          badge: "Kader",
                          badgeTone: "emerald" as const,
                        },
                        {
                          href: "/personal/aktivitas",
                          label: "Aktivitas & Tiket Saya",
                          icon: Compass,
                          active: pathname.startsWith("/personal/aktivitas"),
                          visible: true,
                        },
                        {
                          href: "/personal/kas",
                          label: "Uang Kas Pengurus",
                          icon: Wallet,
                          active: pathname.startsWith("/personal/kas"),
                          visible: Boolean(data.duesSummary),
                          badge:
                            data.duesSummary && data.duesSummary.rejected_count > 0
                              ? "Upload Ulang"
                              : data.duesSummary && data.duesSummary.pending_review_count > 0
                                ? "Review"
                                : undefined,
                          badgeTone:
                            data.duesSummary && data.duesSummary.rejected_count > 0
                              ? ("rose" as const)
                              : ("amber" as const),
                        },
                      ] as Array<{
                        href: string;
                        label: string;
                        icon: React.ComponentType<{ className?: string }>;
                        active: boolean;
                        visible: boolean;
                        badge?: string;
                        badgeTone?: "emerald" | "amber" | "rose";
                      }>
                    )
                      .filter((item) => item.visible)
                      .map((item) => {
                        const Icon = item.icon;
                        const badgeCls =
                          item.badgeTone === "rose"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : item.badgeTone === "amber"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200";
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setProfileMenuOpen(false)}
                            aria-current={item.active ? "page" : undefined}
                            className={`flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${item.active
                              ? "bg-brand-burgundy/10 text-brand-burgundy font-semibold border border-brand-burgundy/25"
                              : "text-wine-950 hover:bg-[#FCF8F6] hover:text-brand-burgundy border border-transparent"
                              }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-1.5 h-4 rounded-full shrink-0 transition-opacity ${item.active ? "bg-brand-burgundy opacity-100" : "opacity-0"
                                  }`}
                                aria-hidden="true"
                              />
                              <Icon
                                className={`w-4 h-4 shrink-0 ${item.active ? "text-brand-burgundy" : "text-[#6B6260]"
                                  }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              {item.badge && (
                                <span className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${badgeCls}`}>
                                  {item.badge}
                                </span>
                              )}
                              {item.active && (
                                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                                  Aktif
                                </span>
                              )}
                            </span>
                          </Link>
                        );
                      })}
                  </div>

                  <div className="border-t border-[#E9E1DC] my-1.5 pt-1.5 space-y-0.5 text-xs">
                    {(() => {
                      const isSecurityActive = pathname.startsWith("/personal/keamanan");
                      return (
                        <Link
                          href="/personal/keamanan"
                          onClick={() => setProfileMenuOpen(false)}
                          aria-current={isSecurityActive ? "page" : undefined}
                          className={`flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${isSecurityActive
                            ? "bg-brand-burgundy/10 text-brand-burgundy font-semibold border border-brand-burgundy/25"
                            : "text-wine-950 hover:bg-[#FCF8F6] hover:text-brand-burgundy border border-transparent"
                            }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className={`w-1.5 h-4 rounded-full shrink-0 ${isSecurityActive ? "bg-brand-burgundy opacity-100" : "opacity-0"
                                }`}
                              aria-hidden="true"
                            />
                            <SlidersHorizontal
                              className={`w-4 h-4 ${isSecurityActive ? "text-brand-burgundy" : "text-[#6B6260]"
                                }`}
                            />
                            <span>Pengaturan Akun</span>
                          </span>
                          {isSecurityActive && (
                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                              Aktif
                            </span>
                          )}
                        </Link>
                      );
                    })()}

                    {permissions.canAccessAdmin && (() => {
                      const isAdmActive = pathname.startsWith("/admin");
                      return (
                        <Link
                          href="/admin/cabinets"
                          onClick={() => setProfileMenuOpen(false)}
                          aria-current={isAdmActive ? "page" : undefined}
                          className={`flex items-center justify-between px-3 py-2 rounded-xl font-semibold transition-colors ${isAdmActive
                            ? "bg-brand-burgundy/12 text-brand-burgundy border border-brand-burgundy/25"
                            : "text-brand-burgundy hover:bg-brand-burgundy/8 border border-transparent"
                            }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className={`w-1.5 h-4 rounded-full shrink-0 ${isAdmActive ? "bg-brand-burgundy opacity-100" : "opacity-0"
                                }`}
                              aria-hidden="true"
                            />
                            <Shield className="w-4 h-4" />
                            <span>Admin Panel Sistem</span>
                          </span>
                          {isAdmActive && (
                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                              Aktif
                            </span>
                          )}
                        </Link>
                      );
                    })()}

                    <Link
                      href="/"
                      target="_blank"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-neutral-dark hover:bg-[#FCF8F6] hover:text-wine-950 transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-1.5 h-4 shrink-0 opacity-0" aria-hidden="true" />
                        <ExternalLink className="w-4 h-4 text-[#6B6260]" />
                        <span>Portal Web Publik</span>
                      </span>
                    </Link>
                  </div>

                  <div className="border-t border-[#E9E1DC] mt-1.5 pt-1.5">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar Sesi</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
