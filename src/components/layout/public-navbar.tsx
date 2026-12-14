"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { UserAvatar } from "@/components/ui/user-avatar";
import {
  ChevronDown,
  Menu,
  X,
  Ticket,
  User as UserIcon,
  LogOut,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  ArrowRight
} from "lucide-react";

interface PublicNavbarProps {
  isSeamlessAtTop?: boolean;
}

export function PublicNavbar({ isSeamlessAtTop = true }: PublicNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, uiPermissions: permissions, activeCabinet, refresh } = useAppData();
  const cabinetLabel = (activeCabinet?.name || "ARTHAKARSA").replace(/^kabinet\s+/i, "").toUpperCase();
  const cabinetLogoSrc = activeCabinet?.logo || "/assets/assets_logo/logo_ARTHAKARSA.PNG";

  const handleLogout = async () => {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // ignore if session already cleared
    }
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    await refresh();
    router.push("/masuk");
  };

  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSubmenu, setMobileSubmenu] = useState<string | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const dropdownTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleMouseEnter = (menuName: string) => {
    if (dropdownTimeoutRef.current) clearTimeout(dropdownTimeoutRef.current);
    setActiveDropdown(menuName);
  };

  const handleMouseLeave = () => {
    dropdownTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 200);
  };

  // Close dropdown on route change & Escape key
  useEffect(() => {
    setActiveDropdown(null);
    setMobileMenuOpen(false);
    setMobileSubmenu(null);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveDropdown(null);
        setMobileMenuOpen(false);
        setMobileSubmenu(null);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const isFloating = !isSeamlessAtTop || isScrolled;

  return (
    <div
      className={`fixed left-0 right-0 z-50 transition-all duration-300 ease-out flex justify-center pointer-events-none ${isFloating ? "top-2.5 sm:top-4 px-2.5 sm:px-4" : "top-0 px-0"
        }`}
    >
      <nav
        aria-label="Navigasi Utama"
        className={`w-full transition-all duration-300 ease-out pointer-events-auto ${isFloating
            ? "max-w-[1520px] glass-navbar rounded-full px-4 sm:px-8 py-2.5 sm:py-4 shadow-xl border border-white/60"
            : "w-full max-w-[1520px] mx-auto px-4 sm:px-8 lg:px-12 py-3 sm:py-3.5 lg:py-4 bg-transparent border-b border-brand-burgundy/10 shadow-none rounded-none"
          }`}
      >
        <div className="flex items-center justify-between w-full gap-2 sm:gap-4">

          {/* Brand Logo & Name (HIPMI + Wordmark Telkom University + Kabinet ARTHAKARSA per design.md) */}
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 relative rounded-xl overflow-hidden shadow-sm border border-gold-400/40 bg-white flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
              <Image
                src="/assets/assets_logo/logo_hipmi.png"
                alt="Logo HIPMI PT Telkom"
                width={32}
                height={32}
                className="object-contain"
                priority
              />
            </div>
            <div className="hidden sm:block h-6 w-px bg-wine-950/15" />

            <div className="hidden md:flex items-center gap-1.5 pl-2 border-l border-wine-950/15 whitespace-nowrap">
              <div className="w-5 h-5 relative flex-shrink-0">
                <Image
                  src={cabinetLogoSrc}
                  alt={`Logo Kabinet ${cabinetLabel}`}
                  width={20}
                  height={20}
                  className="object-contain"
                />
              </div>
              <span className="font-serif font-bold text-xs xl:text-sm text-brand-burgundy tracking-wide whitespace-nowrap">
                {cabinetLabel}
              </span>
            </div>
            <div className="flex flex-col sm:hidden">
              <span className="font-serif font-bold text-xs text-wine-950 tracking-wider whitespace-nowrap">
                HIPMI CENTRAL
              </span>
              <span className="text-[9px] text-neutral-dark tracking-widest uppercase font-semibold whitespace-nowrap">
                {cabinetLabel}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-1 xl:gap-2 shrink-0">
            {/* 1. Beranda */}
            <Link
              href="/"
              className={`px-3.5 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium transition-all whitespace-nowrap ${pathname === "/"
                  ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                  : "text-neutral-black hover:text-brand-burgundy hover:bg-wine-950/5"
                }`}
            >
              Beranda
            </Link>

            {/* 2. Tentang Kami */}
            <Link
              href="/tentang-kami"
              className={`px-3.5 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium transition-all whitespace-nowrap ${pathname.startsWith("/tentang-kami")
                  ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                  : "text-neutral-black hover:text-brand-burgundy hover:bg-wine-950/5"
                }`}
            >
              Tentang Kami
            </Link>

            {/* 3. Organisasi (Mega Dropdown) */}
            <div
              className="relative"
              onMouseEnter={() => handleMouseEnter("organisasi")}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={() => setActiveDropdown(activeDropdown === "organisasi" ? null : "organisasi")}
                className={`px-3.5 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium flex items-center gap-1 transition-all whitespace-nowrap ${pathname.startsWith("/organisasi")
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "text-neutral-black hover:text-brand-burgundy hover:bg-wine-950/5"
                  }`}
              >
                <span className="whitespace-nowrap">Organisasi</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>

              {/* Mega Dropdown Organisasi */}
              {activeDropdown === "organisasi" && (
                <div className="absolute top-full left-0 mt-2 w-72 p-2 rounded-2xl glass-dropdown shadow-2xl border border-white/70 animate-in fade-in slide-in-from-top-2 duration-150 flex flex-col gap-1.5">
                  {[
                    {
                      title: "Kabinet Aktif",
                      desc: "Filosofi lambang, struktur & arsip",
                      href: "/organisasi/kabinet",
                      img: "/assets/assest_navbar_dropdown/01-kabinet.png"
                    },
                    {
                      title: "Bidang Organisasi",
                      desc: "4 pilar bidang pembinaan",
                      href: "/organisasi/bidang",
                      img: "/assets/assest_navbar_dropdown/02-bidang.png"
                    },
                    {
                      title: "Kompartemen",
                      desc: "8 unit spesialis pelaksana",
                      href: "/organisasi/kompartemen",
                      img: "/assets/assest_navbar_dropdown/01-kompartemen.png"
                    },
                    {
                      title: "Program Kerja",
                      desc: "Direktori agenda proker",
                      href: "/organisasi/program-kerja",
                      img: "/assets/assest_navbar_dropdown/02-program-kerja.png"
                    }
                  ].map((item) => {
                    const isItemActive = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`p-2 rounded-xl transition-all flex items-center gap-3 group ${
                          isItemActive
                            ? "bg-brand-burgundy/10 border border-brand-burgundy/30 shadow-xs"
                            : "bg-white/50 hover:bg-gold-50/80 border border-gold-500/15 hover:border-gold-400/40"
                        }`}
                      >
                        <div className={`w-10 h-10 relative flex-shrink-0 rounded-lg overflow-hidden flex items-center justify-center transition-colors ${
                          isItemActive
                            ? "bg-brand-burgundy/15 border border-brand-burgundy/25"
                            : "bg-surface-ivory/60"
                        }`}>
                          <Image
                            src={item.img}
                            alt={item.title}
                            width={32}
                            height={32}
                            className="object-contain group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className={`text-xs truncate transition-colors ${
                              isItemActive
                                ? "font-bold text-brand-burgundy"
                                : "font-semibold text-wine-950 group-hover:text-brand-burgundy"
                            }`}>
                              {item.title}
                            </h4>
                            {isItemActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-neutral-dark truncate mt-0.5">
                            {item.desc}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Aktivitas (Mega Dropdown) */}
            <div
              className="relative"
              onMouseEnter={() => handleMouseEnter("aktivitas")}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={() => setActiveDropdown(activeDropdown === "aktivitas" ? null : "aktivitas")}
                className={`px-3.5 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium flex items-center gap-1 transition-all whitespace-nowrap ${pathname.startsWith("/aktivitas")
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "text-neutral-black hover:text-brand-burgundy hover:bg-wine-950/5"
                  }`}
              >
                <span className="whitespace-nowrap">Aktivitas</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>

              {/* Mega Dropdown Aktivitas */}
              {activeDropdown === "aktivitas" && (
                <div className="absolute top-full left-0 mt-2 w-72 p-2 rounded-2xl glass-dropdown shadow-2xl border border-white/70 animate-in fade-in slide-in-from-top-2 duration-150 flex flex-col gap-1.5">
                  {[
                    {
                      title: "Agenda & Tiket",
                      desc: "Event, workshop & e-tiket",
                      href: "/aktivitas/agenda",
                      img: "/assets/assest_navbar_dropdown/05-agenda-tiket.png"
                    },
                    {
                      title: "Berita & Artikel",
                      desc: "Kabar ormawa & edukasi bisnis",
                      href: "/aktivitas/berita",
                      img: "/assets/assest_navbar_dropdown/06-berita.png"
                    },
                    {
                      title: "Mitra Media",
                      desc: "Kerjasama publikasi & promosi acara",
                      href: "/aktivitas/media-partner",
                      img: "/assets/assest_navbar_dropdown/07-media-partner.png"
                    }
                  ].map((item) => {
                    const isItemActive = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`p-2 rounded-xl transition-all flex items-center gap-3 group ${
                          isItemActive
                            ? "bg-brand-burgundy/10 border border-brand-burgundy/30 shadow-xs"
                            : "bg-white/50 hover:bg-gold-50/80 border border-gold-500/15 hover:border-gold-400/40"
                        }`}
                      >
                        <div className={`w-10 h-10 relative flex-shrink-0 rounded-lg overflow-hidden flex items-center justify-center transition-colors ${
                          isItemActive
                            ? "bg-brand-burgundy/15 border border-brand-burgundy/25"
                            : "bg-surface-ivory/60"
                        }`}>
                          <Image
                            src={item.img}
                            alt={item.title}
                            width={32}
                            height={32}
                            className="object-contain group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className={`text-xs truncate transition-colors ${
                              isItemActive
                                ? "font-bold text-brand-burgundy"
                                : "font-semibold text-wine-950 group-hover:text-brand-burgundy"
                            }`}>
                              {item.title}
                            </h4>
                            {isItemActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-neutral-dark truncate mt-0.5">
                            {item.desc}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 5. Karya Kader (Mega Dropdown) */}
            <div
              className="relative"
              onMouseEnter={() => handleMouseEnter("karya")}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={() => setActiveDropdown(activeDropdown === "karya" ? null : "karya")}
                className={`px-3.5 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium flex items-center gap-1 transition-all whitespace-nowrap ${pathname.startsWith("/karya-kader")
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "text-neutral-black hover:text-brand-burgundy hover:bg-wine-950/5"
                  }`}
              >
                <span className="whitespace-nowrap">Karya Kader</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>

              {/* Mega Dropdown Karya */}
              {activeDropdown === "karya" && (
                <div className="absolute top-full left-0 mt-2 w-72 p-2 rounded-2xl glass-dropdown shadow-2xl border border-white/70 animate-in fade-in slide-in-from-top-2 duration-150 flex flex-col gap-1.5">
                  {[
                    {
                      title: "Bisnis Kader",
                      desc: "Produk & jasa wirausaha",
                      href: "/karya-kader/bisnis",
                      img: "/assets/assest_navbar_dropdown/03-bisnis-kader.png"
                    },
                    {
                      title: "Prestasi Kader",
                      desc: "Rekam jejak juara & karya",
                      href: "/karya-kader/prestasi",
                      img: "/assets/assest_navbar_dropdown/04-prestasi-kader.png"
                    }
                  ].map((item) => {
                    const isItemActive = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`p-2 rounded-xl transition-all flex items-center gap-3 group ${
                          isItemActive
                            ? "bg-brand-burgundy/10 border border-brand-burgundy/30 shadow-xs"
                            : "bg-white/50 hover:bg-gold-50/80 border border-gold-500/15 hover:border-gold-400/40"
                        }`}
                      >
                        <div className={`w-10 h-10 relative flex-shrink-0 rounded-lg overflow-hidden flex items-center justify-center transition-colors ${
                          isItemActive
                            ? "bg-brand-burgundy/15 border border-brand-burgundy/25"
                            : "bg-surface-ivory/60"
                        }`}>
                          <Image
                            src={item.img}
                            alt={item.title}
                            width={32}
                            height={32}
                            className="object-contain group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className={`text-xs truncate transition-colors ${
                              isItemActive
                                ? "font-bold text-brand-burgundy"
                                : "font-semibold text-wine-950 group-hover:text-brand-burgundy"
                            }`}>
                              {item.title}
                            </h4>
                            {isItemActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-neutral-dark truncate mt-0.5">
                            {item.desc}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 6. Kotak Suara */}
            <Link
              href="/kotak-suara"
              className={`px-3.5 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium transition-all whitespace-nowrap ${pathname === "/kotak-suara"
                  ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                  : "text-neutral-black hover:text-brand-burgundy hover:bg-wine-950/5"
                }`}
            >
              Kotak Suara
            </Link>
          </div>

          {/* Right Section: Cek Tiket Shortcut + Masuk + User Session / Auth */}
          <div className="hidden lg:flex items-center gap-2 xl:gap-2.5 shrink-0">
            {/* Cek Tiket Shortcut */}
            <Link
              href="/aktivitas/agenda/cek-tiket"
              className="px-3.5 xl:px-4 py-2 rounded-full text-xs font-medium text-brand-burgundy hover:text-brand-darkWine bg-gold-50/90 hover:bg-gold-100 border border-gold-400/40 transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
            >
              <Ticket className="w-3.5 h-3.5 text-gold-700 shrink-0" />
              <span className="whitespace-nowrap">Cek Tiket</span>
            </Link>

            {/* Tombol Masuk (hanya saat belum ada sesi) atau User Session Dropdown */}
            {!currentUser ? (
              <Link
                href="/masuk"
                className="px-4 xl:px-5 py-2 rounded-full text-xs font-semibold text-white bg-brand-burgundy hover:bg-wine-950 shadow-sm hover:shadow transition-all duration-200 whitespace-nowrap shrink-0"
              >
                Masuk
              </Link>
            ) : (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 px-3 xl:px-3.5 py-1.5 xl:py-2 rounded-full bg-surface-ivory/90 hover:bg-white border border-wine-950/15 text-xs text-wine-950 transition-all shadow-sm whitespace-nowrap shrink-0"
                >
                  <UserAvatar
                    src={currentUser.avatar_url}
                    name={currentUser.name}
                    className="w-6 h-6 rounded-full"
                    textClassName="text-[11px]"
                  />
                  <span className="font-medium max-w-[100px] xl:max-w-[125px] truncate whitespace-nowrap">{currentUser.name}</span>
                  <ChevronDown className="w-3 h-3 text-neutral-dark shrink-0" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 p-2 rounded-2xl glass-dropdown shadow-2xl border border-white/70 animate-in fade-in slide-in-from-top-2 duration-150 z-50">
                    <div className="px-3 py-2 border-b border-wine-950/10 mb-1">
                      <p className="text-xs font-bold text-wine-950 truncate">{currentUser.name}</p>
                      <p className="text-[11px] text-neutral-dark truncate">{currentUser.email}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-wine-900 text-gold-200 capitalize font-medium">
                          {currentUser.base_role.replace("_", " ")}
                        </span>
                        {currentUser.cadre_status === "verified" && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">
                            Kader Aktif
                          </span>
                        )}
                      </div>
                    </div>

                    <Link
                      href="/personal/dashboard"
                      aria-current={pathname.startsWith("/personal") ? "page" : undefined}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors ${
                        pathname.startsWith("/personal")
                          ? "bg-brand-burgundy/10 text-brand-burgundy font-semibold border border-brand-burgundy/25"
                          : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>Dasbor Pribadi</span>
                      </span>
                      {pathname.startsWith("/personal") && (
                        <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                          Aktif
                        </span>
                      )}
                    </Link>

                    {permissions.canAccessOrganization && (
                      <Link
                        href="/organization/dashboard"
                        aria-current={pathname.startsWith("/organization") ? "page" : undefined}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors ${
                          pathname.startsWith("/organization")
                            ? "bg-brand-burgundy/10 text-brand-burgundy font-semibold border border-brand-burgundy/25"
                            : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-brand-burgundy" />
                          <span>Area Tata Kelola Organisasi</span>
                        </span>
                        {pathname.startsWith("/organization") && (
                          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                            Aktif
                          </span>
                        )}
                      </Link>
                    )}

                    {permissions.canAccessAdmin && (
                      <Link
                        href="/admin/cabinets"
                        aria-current={pathname.startsWith("/admin") ? "page" : undefined}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors ${
                          pathname.startsWith("/admin")
                            ? "bg-brand-burgundy/10 text-brand-burgundy font-semibold border border-brand-burgundy/25"
                            : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-gold-700" />
                          <span>Panel Pengelola Sistem</span>
                        </span>
                        {pathname.startsWith("/admin") && (
                          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full bg-brand-burgundy text-white">
                            Aktif
                          </span>
                        )}
                      </Link>
                    )}

                    <div className="border-t border-wine-950/10 my-1 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-red-700 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Action & Labeled Menu Button (>= 44px touch targets) */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <Link
              href="/aktivitas/agenda/cek-tiket"
              aria-label="Cek Tiket Acara"
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-full bg-gold-50 hover:bg-gold-100 border border-gold-400/50 text-brand-burgundy inline-flex items-center justify-center gap-1.5 transition-colors active:scale-95"
            >
              <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden xs:inline text-xs font-semibold">Tiket</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Tutup Menu Navigasi" : "Buka Menu Navigasi"}
              className="min-h-[44px] px-3.5 rounded-full bg-brand-burgundy/8 hover:bg-brand-burgundy/15 border border-brand-burgundy/20 text-wine-950 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors active:scale-95"
            >
              {mobileMenuOpen ? (
                <>
                  <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tutup</span>
                </>
              ) : (
                <>
                  <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Menu</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Menu Dropdown Drawer: 6 Main Menus + Accordion Submenus with Official Assets */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-2.5 p-3.5 rounded-3xl bg-[#FFFDFB]/98 backdrop-blur-xl shadow-2xl border border-gold-400/40 space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-150 max-h-[calc(100dvh-5.5rem)] overflow-y-auto">
            {/* User profile row */}
            {currentUser && (
              <div className="p-2.5 rounded-2xl bg-surface-ivory border border-gold-500/20 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar
                    src={currentUser.avatar_url}
                    name={currentUser.name}
                    className="w-8 h-8 rounded-full"
                    textClassName="text-xs"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-wine-950 truncate">{currentUser.name}</p>
                    <p className="text-[10px] text-neutral-dark font-mono truncate capitalize">{currentUser.base_role.replace("_", " ")}</p>
                  </div>
                </div>
                <Link
                  href="/personal/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[38px] px-3 rounded-xl bg-brand-burgundy text-white text-xs font-semibold inline-flex items-center shrink-0"
                >
                  Dasbor
                </Link>
              </div>
            )}

            {/* 6 Main Menu Items with Nested Accordion Dropdowns & Assets */}
            <div className="space-y-1 text-sm">
              {/* 1. Beranda */}
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                  pathname === "/"
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy font-medium"
                }`}
              >
                <span>Beranda</span>
                {pathname === "/" && <span className="w-1.5 h-1.5 rounded-full bg-gold-300 shrink-0" />}
              </Link>

              {/* 2. Tentang Kami */}
              <Link
                href="/tentang-kami"
                onClick={() => setMobileMenuOpen(false)}
                className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                  pathname.startsWith("/tentang-kami")
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy font-medium"
                }`}
              >
                <span>Tentang Kami</span>
                {pathname.startsWith("/tentang-kami") && <span className="w-1.5 h-1.5 rounded-full bg-gold-300 shrink-0" />}
              </Link>

              {/* 3, 4, 5. Accordion Sub-Menus with Official Assets (Organisasi, Aktivitas, Karya Kader) */}
              {[
                {
                  id: "organisasi",
                  label: "Organisasi",
                  prefix: "/organisasi",
                  items: [
                    {
                      title: "Kabinet Aktif",
                      desc: "Filosofi lambang, struktur & arsip",
                      href: "/organisasi/kabinet",
                      img: "/assets/assest_navbar_dropdown/01-kabinet.png",
                    },
                    {
                      title: "Bidang Organisasi",
                      desc: "4 pilar bidang pembinaan",
                      href: "/organisasi/bidang",
                      img: "/assets/assest_navbar_dropdown/02-bidang.png",
                    },
                    {
                      title: "Kompartemen",
                      desc: "8 unit spesialis pelaksana",
                      href: "/organisasi/kompartemen",
                      img: "/assets/assest_navbar_dropdown/01-kompartemen.png",
                    },
                    {
                      title: "Program Kerja",
                      desc: "Direktori agenda proker",
                      href: "/organisasi/program-kerja",
                      img: "/assets/assest_navbar_dropdown/02-program-kerja.png",
                    },
                  ],
                },
                {
                  id: "aktivitas",
                  label: "Aktivitas",
                  prefix: "/aktivitas",
                  items: [
                    {
                      title: "Agenda & Tiket",
                      desc: "Event, workshop & e-tiket",
                      href: "/aktivitas/agenda",
                      img: "/assets/assest_navbar_dropdown/05-agenda-tiket.png",
                    },
                    {
                      title: "Berita & Artikel",
                      desc: "Kabar ormawa & edukasi bisnis",
                      href: "/aktivitas/berita",
                      img: "/assets/assest_navbar_dropdown/06-berita.png",
                    },
                    {
                      title: "Mitra Media",
                      desc: "Kerjasama publikasi & promosi acara",
                      href: "/aktivitas/media-partner",
                      img: "/assets/assest_navbar_dropdown/07-media-partner.png",
                    },
                  ],
                },
                {
                  id: "karya",
                  label: "Karya Kader",
                  prefix: "/karya-kader",
                  items: [
                    {
                      title: "Bisnis Kader",
                      desc: "Produk & jasa wirausaha",
                      href: "/karya-kader/bisnis",
                      img: "/assets/assest_navbar_dropdown/03-bisnis-kader.png",
                    },
                    {
                      title: "Prestasi Kader",
                      desc: "Rekam jejak juara & karya",
                      href: "/karya-kader/prestasi",
                      img: "/assets/assest_navbar_dropdown/04-prestasi-kader.png",
                    },
                  ],
                },
              ].map((group) => {
                const isGroupActive = pathname.startsWith(group.prefix);
                const isExpanded = mobileSubmenu === group.id;

                return (
                  <div key={group.id} className="rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setMobileSubmenu(isExpanded ? null : group.id)}
                      aria-expanded={isExpanded}
                      className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                        isGroupActive
                          ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                          : isExpanded
                          ? "bg-gold-50/90 text-brand-burgundy font-semibold"
                          : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy font-medium"
                      }`}
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isExpanded && (
                      <div className="mt-1.5 ml-2 pl-2.5 border-l-2 border-gold-300/70 space-y-1.5 pb-1 animate-in fade-in slide-in-from-top-1 duration-150">
                        {group.items.map((item) => {
                          const isItemActive = pathname.startsWith(item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setMobileMenuOpen(false)}
                              className={`min-h-[48px] p-2 rounded-xl transition-all flex items-center gap-3 ${
                                isItemActive
                                  ? "bg-brand-burgundy/10 border border-brand-burgundy/30"
                                  : "bg-white hover:bg-gold-50/80 border border-gold-400/20"
                              }`}
                            >
                              <div
                                className={`w-9 h-9 relative shrink-0 rounded-lg overflow-hidden flex items-center justify-center ${
                                  isItemActive
                                    ? "bg-brand-burgundy/15 border border-brand-burgundy/25"
                                    : "bg-surface-ivory"
                                }`}
                              >
                                <Image
                                  src={item.img}
                                  alt={item.title}
                                  width={28}
                                  height={28}
                                  className="object-contain"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`text-xs truncate ${
                                      isItemActive
                                        ? "font-bold text-brand-burgundy"
                                        : "font-semibold text-wine-950"
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                  {isItemActive && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy shrink-0" />
                                  )}
                                </div>
                                <span className="text-[11px] text-neutral-dark truncate block">
                                  {item.desc}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* 6. Kotak Suara */}
              <Link
                href="/kotak-suara"
                onClick={() => setMobileMenuOpen(false)}
                className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                  pathname === "/kotak-suara"
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "text-neutral-black hover:bg-gold-50/80 hover:text-brand-burgundy font-medium"
                }`}
              >
                <span>Kotak Suara</span>
                {pathname === "/kotak-suara" && <span className="w-1.5 h-1.5 rounded-full bg-gold-300 shrink-0" />}
              </Link>
            </div>

            <div className="pt-2.5 border-t border-wine-950/10 grid grid-cols-2 gap-2 text-xs">
              <Link
                href="/masuk"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[42px] rounded-xl bg-brand-burgundy/10 text-brand-burgundy font-semibold inline-flex items-center justify-center px-3"
              >
                Masuk Akun
              </Link>
              <Link
                href="/daftar"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[42px] rounded-xl bg-surface-ivory border border-wine-950/15 text-wine-950 font-semibold inline-flex items-center justify-center px-3"
              >
                Daftar Mahasiswa
              </Link>
            </div>
          </div>
        )}
      </nav>
    </div>
  );
}
